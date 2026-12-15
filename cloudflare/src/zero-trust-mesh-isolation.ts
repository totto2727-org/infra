import * as cloudflare from '@pulumi/cloudflare'

import * as config from './config.ts'

// Cloudflare assigns `non_identity@<team-name>.cloudflareaccess.com` to devices
// enrolled via a Service Token (Service Auth) policy.
const serviceTokenEnrollmentEmail = 'non_identity@totto2727.cloudflareaccess.com'
const serviceTokenIdentity = `identity.email in {"${serviceTokenEnrollmentEmail}"}`
const nonServiceTokenIdentity = `not (identity.email in {"${serviceTokenEnrollmentEmail}"})`

// Non-overlapping /24 subnets from 100.80.0.0/12 (inside CGNAT 100.64.0.0/10,
// avoiding default Cloudflare Source 100.64.0.0/12, default WARP 100.96.0.0/12,
// and Cloudflare Private LB 100.112.0.0/16).
export const humanMeshSubnetCidr = '100.80.1.0/24'
export const aiBotMeshSubnetCidr = '100.80.2.0/24'
const defaultWarpIpv4SubnetCidr = '100.96.0.0/12'
const defaultWarpIpv6SubnetCidr = '2606:4700:cf1:1000::/64'

export const humanDeviceSubnet = new cloudflare.ZeroTrustDeviceSubnet(
  config.resourceName('human-device-subnet'),
  {
    accountId: config.accountID,
    comment: 'Dedicated WARP Mesh IPv4 subnet for human / passkey-enrolled devices.',
    name: config.resourceName('human-device-subnet'),
    network: humanMeshSubnetCidr,
  },
  { protect: true },
)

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

export const humanDeviceIpProfile = new cloudflare.ZeroTrustDeviceIpProfile(
  config.resourceName('human-device-ip-profile'),
  {
    accountId: config.accountID,
    description: 'Assign human / passkey-enrolled devices to the dedicated 100.80.1.0/24 Mesh subnet.',
    enabled: true,
    match: 'identity.email in {"kaihatu.totto2727@gmail.com" "hayato.2000.0727@gmail.com"}',
    name: config.resourceName('human-device-ip-profile'),
    precedence: 200,
    subnetId: humanDeviceSubnet.id,
  },
  { protect: true },
)

// Gateway Network (L4) policies enforcing Mesh isolation:
// - Human -> Bot subnet: Allow
// - Bot -> Bot subnet: Allow
// - Bot -> Human subnet, default WARP IPv4 (100.96.0.0/12), and WARP IPv6 Mesh: Block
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
      'Block AI bot guests from initiating connections to human Mesh devices (100.80.1.0/24, default 100.96.0.0/12) or WARP Mesh IPv6.',
    enabled: true,
    filters: ['l4'],
    identity: serviceTokenIdentity,
    name: config.resourceName('gateway-mesh-bot-block-non-bot'),
    precedence: 230,
    traffic: `net.dst.ip in {${defaultWarpIpv4SubnetCidr} ${humanMeshSubnetCidr} ${defaultWarpIpv6SubnetCidr}}`,
  },
  { protect: true },
)
