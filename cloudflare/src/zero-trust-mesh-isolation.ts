import * as cloudflare from '@pulumi/cloudflare'

import * as config from './config.ts'

// Cloudflare assigns `non_identity@<team-name>.cloudflareaccess.com` to all devices
// enrolled via a Service Token (Service Auth) policy. Neither `ZeroTrustDeviceIpProfile.match`
// nor `ZeroTrustGatewayPolicy.identity` supports `identity.service_token_uuid`, so IP subnet
// assignment and L4 Mesh isolation match the shared Service Token email while role separation
// (Mesh-only `warp-bot-mesh` vs Local proxy `warp-ai-bot`) is enforced via Device Custom Profiles.
const serviceTokenEnrollmentEmail = 'non_identity@totto2727.cloudflareaccess.com'
const serviceTokenIdentity = `identity.email in {"${serviceTokenEnrollmentEmail}"}`
const nonServiceTokenIdentity = `not (identity.email in {"${serviceTokenEnrollmentEmail}"})`

// Human / passkey-enrolled devices remain on the account's default WARP IPv4 subnet
// (100.96.0.0/12). AI bot guests enrolled via Service Token are assigned to a
// non-overlapping /24 from 100.80.0.0/12 (avoiding default Cloudflare Source
// 100.64.0.0/12, default WARP 100.96.0.0/12, and Private LB 100.112.0.0/16).
export const aiBotMeshSubnetCidr = '100.80.2.0/24'
const defaultWarpIpv4SubnetCidr = '100.96.0.0/12'
const defaultWarpIpv6SubnetCidr = '2606:4700:cf1:1000::/64'

export const aiBotDeviceSubnet = new cloudflare.ZeroTrustDeviceSubnet(
  config.resourceName('ai-bot-device-subnet'),
  {
    accountId: config.accountID,
    comment: 'Dedicated WARP Mesh IPv4 subnet for Service Token enrolled AI bot guests.',
    name: config.resourceName('ai-bot-device-subnet'),
    network: aiBotMeshSubnetCidr,
  },
  { protect: true },
)

export const aiBotDeviceIpProfile = new cloudflare.ZeroTrustDeviceIpProfile(
  config.resourceName('ai-bot-device-ip-profile'),
  {
    accountId: config.accountID,
    description: 'Assign AI bot guests enrolled via Service Token to the dedicated 100.80.2.0/24 Mesh subnet.',
    enabled: true,
    match: `identity.email == "${serviceTokenEnrollmentEmail}"`,
    name: config.resourceName('ai-bot-device-ip-profile'),
    precedence: 100,
    subnetId: aiBotDeviceSubnet.id,
  },
  { protect: true },
)

// Gateway Network (L4) policies enforcing Mesh isolation:
// - Human -> Bot subnet: Allow
// - Bot -> Bot subnet: Allow
// - Bot -> Default WARP IPv4 (human devices, 100.96.0.0/12) and WARP IPv6 Mesh: Block
export const gatewayMeshHumanToBotAllowPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-mesh-human-to-bot-allow'),
  {
    accountId: config.accountID,
    action: 'allow',
    description: 'Allow human devices to reach AI bot guests in the 100.80.2.0/24 Mesh subnet.',
    enabled: true,
    filters: ['l4'],
    identity: nonServiceTokenIdentity,
    name: config.resourceName('gateway-mesh-human-to-bot-allow'),
    precedence: 210,
    traffic: `net.dst.ip in {${aiBotMeshSubnetCidr}}`,
  },
  { protect: true },
)

export const gatewayMeshBotToBotAllowPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-mesh-bot-to-bot-allow'),
  {
    accountId: config.accountID,
    action: 'allow',
    description: 'Allow AI bot guests to reach other AI bot guests in the 100.80.2.0/24 Mesh subnet.',
    enabled: true,
    filters: ['l4'],
    identity: serviceTokenIdentity,
    name: config.resourceName('gateway-mesh-bot-to-bot-allow'),
    precedence: 220,
    traffic: `net.dst.ip in {${aiBotMeshSubnetCidr}}`,
  },
  { protect: true },
)

export const gatewayMeshBotBlockNonBotPolicy = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-mesh-bot-block-non-bot'),
  {
    accountId: config.accountID,
    action: 'block',
    description:
      'Block AI bot guests from initiating connections to human Mesh devices (default 100.96.0.0/12) or WARP Mesh IPv6.',
    enabled: true,
    filters: ['l4'],
    identity: serviceTokenIdentity,
    name: config.resourceName('gateway-mesh-bot-block-non-bot'),
    precedence: 230,
    traffic: `net.dst.ip in {${defaultWarpIpv4SubnetCidr} ${defaultWarpIpv6SubnetCidr}}`,
  },
  { protect: true },
)

// Recheck WARP registrations before deployment and whenever a peer re-enrolls.
const humanOrcaPeers = [
  { ip: '100.96.0.1', port: 6768 },
  { ip: '100.96.0.2', port: 17672 },
  { ip: '100.96.0.4', port: 17674 },
]

const oracleOrcaPeer = { ip: '100.80.2.2', port: 16768 }

const orcaDestination = ({ ip, port }: { ip: string; port: number }) =>
  `(net.dst.ip in {${ip}} and net.dst.port == ${port})`

const destinations = [...humanOrcaPeers, oracleOrcaPeer].map(orcaDestination)
const humanOrcaSourceIps = humanOrcaPeers.map((peer) => peer.ip)
// Gateway logs record WARP CGNAT addresses in SourceInternalIP, not SourceIP.
// Human peers allow TCP only from the other two human peers; Oracle allows TCP from all three human peers
// and cannot initiate outbound Orca Mesh connections.
const routes = [
  ...humanOrcaPeers.map((peer) => {
    const sources = humanOrcaSourceIps.filter((sourceIp) => sourceIp !== peer.ip).join(' ')
    return `(ip.src_internal in {${sources}} and ${orcaDestination(peer)})`
  }),
  `(ip.src_internal in {${humanOrcaSourceIps.join(' ')}} and ${orcaDestination(oracleOrcaPeer)})`,
]

// Install the fallback first so partial deployment fails closed.
export const orcaBlock = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-mesh-orca-block'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-mesh-orca-block'),
    action: 'block',
    enabled: true,
    filters: ['l4'],
    precedence: 200,
    traffic: destinations.join(' or '),
  },
  { protect: true },
)

export const orcaAllow = new cloudflare.ZeroTrustGatewayPolicy(
  config.resourceName('gateway-mesh-orca-allow'),
  {
    accountId: config.accountID,
    name: config.resourceName('gateway-mesh-orca-allow'),
    action: 'allow',
    enabled: true,
    filters: ['l4'],
    precedence: 190,
    traffic: `net.protocol == "tcp" and (${routes.join(' or ')})`,
  },
  { protect: true, dependsOn: [orcaBlock] },
)
