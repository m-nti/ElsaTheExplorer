# IONOS host verification (#22)

**Date:** 2026-12-06
**Host:** `access858061651.webspace-data.io` (SSH/SFTP)
**Public domain:** `elsa.marceldoering.net`
**Probe payload (JSON):** [`ionos-host-capabilities.json`](./ionos-host-capabilities.json)

## Method

A temporary PHP probe was written to the live document root over SSH (key auth),
fetched over HTTPS, and deleted immediately with `rm -f`. No credential was printed or
stored.
The domain currently resolves to an IONOS parking IP, so the vhost was addressed
directly with `curl --resolve elsa.marceldoering.net:443:217.160.196.242`.

- **Domain DNS:** `217.160.0.154` (parking) — **not** the webspace `217.160.196.242`.
- **Document root (confirmed by a 200 marker):** the nested, recursively uploaded
  `…/htdocs/kunden/homepages/41/d858061651/htdocs/ehren-elsa`. The SSH view is
  `/kunden/homepages/41/d858061651/…`; PHP's `__DIR__` reports the chroot view
  `/homepages/41/d858061651/…`. Both name the same directory.
- **Marker test:** a file written to that directory was served at `/`; a file in
  `htdocs/` was not. The nested directory is the real vhost root.

## Results

| Capability | Measured | Consequence |
|---|---|---|
| PHP | 8.4.28, CGI/FastCGI | OK |
| `memory_limit` | `-1` (unlimited) | Keep the pixel/byte ceilings; do not rely on a host cap |
| `max_execution_time` | 50000 | OK |
| `display_errors` | off (empty string) | OK |
| GD | 2.3.3; JPEG, PNG, **WebP**, **AVIF** | WebP default, JPEG fallback |
| Imagick | **absent** | No server-side HEIC; client `heic2any` fallback, `415` for undecodable |
| EXIF | present | Orientation handling available |
| Docroot writable | yes | Staging/derivative writes OK |
| Directory above webroot writable | yes | Cache can live above the webroot |
| `photos/.cache` | exists | Fallback cache location is ready |
| 24.47 MP GD (5712×4284) | **GD encode proxy**: synthetic allocation + JPEG 383,393 B | The host can allocate/encode at this size; a real hero through `photos.php` is still to run (AC2) |
| Direct `/photos/<file>` | **HTTP 200** | **Deny is not live**; v1 originals are public |

## Findings that need action

1. **Originals are public.** `https://…/photos/<file>` returned 200 for the v1
   site. The repo’s root `.htaccess` deny is not deployed. P0.
2. **The domain is parked.** DNS points at `217.160.0.154`; the webspace vhost is
   only reachable by `--resolve`. The domain must be attached to the webspace.
3. **The docroot is a nested recursive path.** The clean deploy target should be a
   flat directory; the current vhost root is
   `…/htdocs/kunden/homepages/…/htdocs/ehren-elsa`.

## Decision

- Keep WebP as the default and JPEG as the fallback (both encoders verified).
- Use `photos/.cache/` plus the repo root `.htaccess` deny (the above-webroot path is
  writable, but the nested docroot makes a flat `photos/.cache` simpler and portable).
- HEIC is client-side only on this host; the server returns `415` for a source it
  cannot decode.
- The derivative layer must call `set_time_limit()` and enforce the fixed 512 MiB working
  budget: `memory_limit = -1` and `max_execution_time = 50000` leave no host backstop for
  concurrent cold renders.
- The 24.47 MP budget is satisfied at the encoder level; the full `photos.php`
  render on a real hero is the remaining live check after the domain/deny fix.
