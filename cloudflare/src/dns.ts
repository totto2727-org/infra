import * as cloudflare from '@pulumi/cloudflare'

import { resourceName, zoneID } from './config.ts'

export const dmarc = new cloudflare.DnsRecord(
  resourceName('dns-dmarc'),
  {
    zoneId: zoneID,
    name: '_dmarc.totto2727.dev',
    type: 'TXT',
    content: '"v=DMARC1; p=none; rua=mailto:360da409adee42c39d6c4a3f54fbdbb6@dmarc-reports.cloudflare.net"',
    ttl: 1,
    proxied: false,
    tags: [],
  },
  { import: `${zoneID}/ebd045e894a1bad55664cbce5afad9ca`, protect: true },
)

// Placeholder proxied discard-only record (RFC 6666 100::) so WARP clients resolve
// fatedb-api.totto2727.dev and hit Gateway Forward -> auth-proxy-fatedb Service Binding,
// while direct public internet traffic has no origin or Worker route to FateDB.
export const fatedbApiDns = new cloudflare.DnsRecord(
  resourceName('dns-fatedb-api'),
  {
    zoneId: zoneID,
    name: 'fatedb-api.totto2727.dev',
    type: 'AAAA',
    content: '100::',
    ttl: 1,
    proxied: true,
    tags: [],
  },
  { protect: true },
)

// Placeholder proxied discard-only record (RFC 6666 100::) so WARP clients resolve
// browser-api.totto2727.dev and hit Gateway Forward -> auth-proxy-cloudflare-browser,
// which forwards directly to api.cloudflare.com without decrypting api.cloudflare.com.
export const browserApiDns = new cloudflare.DnsRecord(
  resourceName('dns-browser-api'),
  {
    zoneId: zoneID,
    name: 'browser-api.totto2727.dev',
    type: 'AAAA',
    content: '100::',
    ttl: 1,
    proxied: true,
    tags: [],
  },
  { protect: true },
)

// Placeholder proxied discard-only record (RFC 6666 100::) so WARP clients resolve
// nix-cache-api.totto2727.dev and hit Gateway Forward -> auth-proxy-nix-cache,
// while direct public internet traffic has no origin or Worker route to the Nix cache.
export const nixCacheApiDns = new cloudflare.DnsRecord(
  resourceName('dns-nix-cache-api'),
  {
    zoneId: zoneID,
    name: 'nix-cache-api.totto2727.dev',
    type: 'AAAA',
    content: '100::',
    ttl: 1,
    proxied: true,
    tags: [],
  },
  { protect: true },
)

// Placeholder proxied discard-only record (RFC 6666 100::) so WARP clients resolve
// git-sign-api.totto2727.dev and hit Gateway Forward -> auth-proxy-git-sign,
// while direct public internet traffic has no origin or Worker route to Git signing.
export const gitSignApiDns = new cloudflare.DnsRecord(
  resourceName('dns-git-sign-api'),
  {
    zoneId: zoneID,
    name: 'git-sign-api.totto2727.dev',
    type: 'AAAA',
    content: '100::',
    ttl: 1,
    proxied: true,
    tags: [],
  },
  { protect: true },
)

// Email Routing controllers own mail MX/DKIM/SPF. Worker DNS is generated.
// Pages CNAMEs stay application-owned. openshell is a separate deletion candidate.
