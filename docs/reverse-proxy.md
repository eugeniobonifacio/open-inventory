# Running behind a reverse proxy

Open Inventory listens on plain HTTP (port `8080` by default) and needs no changes to run behind a
reverse proxy. This page lists what the proxy must allow and gives ready-to-adapt examples for
Caddy, nginx and Traefik.

## Requirements

1. **A dedicated host name** such as `inventory.example.org`. The app uses absolute paths (`/api`,
   `/files`, `/assets`, the service worker at `/`), so it **cannot be served under a sub-path**
   like `example.org/inventory/`.
2. **Uploads up to 50 MB.** Documents can be that large; allow a bit more for multipart overhead.
   nginx defaults to 1 MB.
3. **Long requests and streaming.** Importing a document from a URL can take up to 30 seconds, and
   the backup zip is streamed and can be large. Raise read timeouts and don't buffer responses.
4. **Authentication, if needed.** The app has no login. If the proxy makes it reachable from
   outside a trusted network, add authentication at the proxy (basic auth, SSO, VPN).

No WebSocket support or special headers are required.

## HTTP or HTTPS?

The app works fully over plain HTTP, which makes it convenient on a private network:

| Feature                                           | HTTP | HTTPS |
| ------------------------------------------------- | :--: | :---: |
| Catalog, search, stock, documents, backup, export |  ✓   |   ✓   |
| Camera capture, photo compression, crop/rotate    |  ✓   |   ✓   |
| PDF previews, paste/drop images                   |  ✓   |   ✓   |
| Install as an app (PWA), offline app shell        |  —   |   ✓   |
| Cached app files and photos (service worker)      |  —   |   ✓   |

Things to check when using a name under a public domain over HTTP:

- **HSTS.** If the parent domain sends `Strict-Transport-Security` with `includeSubDomains`,
  browsers that have visited it will force HTTPS on every subdomain, and `http://` will stop
  working. Check with `curl -sI https://example.org | grep -i strict-transport`.
- **Chrome's HTTPS upgrades.** Recent Chrome versions try HTTPS first and may warn before falling
  back to HTTP on public names. Names that resolve to private addresses (10.x, 172.16–31.x,
  192.168.x) are treated as private networks and usually fall back without warnings.

For HTTPS on an internal-only host name, use a real certificate obtained with the ACME **DNS-01**
challenge (supported by Caddy, Traefik and certbot). The host doesn't need to be reachable from the
internet; only a DNS record must be updatable.

## Docker networking

If the proxy runs on the same machine, publish the app on the loopback interface only, so it can be
reached through the proxy alone:

```yaml
services:
  open-inventory:
    ports:
      - '127.0.0.1:8080:8080'
```

If the proxy is itself a container, put both on the same Docker network, drop `ports:` and point
the proxy at `open-inventory:8080`.

## Caddy

Caddy obtains and renews certificates automatically.

```caddy
inventory.example.org {
	# Optional login. Generate the hash with: caddy hash-password
	# basic_auth {
	# 	alice $2a$14$...
	# }

	request_body {
		max_size 60MB
	}

	reverse_proxy 127.0.0.1:8080 {
		# Stream large responses (backup zip) without buffering.
		flush_interval -1
	}
}
```

**Internal name, self-managed certificate:** add `tls internal` inside the site block. Caddy then
uses its own local CA; install its root certificate (`caddy trust`, or copy it from Caddy's data
directory) on each device once.

**Internal name, public certificate (DNS-01):** build Caddy with your DNS provider's module (see
[caddy-dns](https://github.com/caddy-dns)) and add, for example:

```caddy
	tls {
		dns cloudflare {env.CLOUDFLARE_API_TOKEN}
	}
```

**HTTP only:** use `http://inventory.example.org { … }` as the site address.

### Caddy and Open Inventory in Docker Compose

```yaml
services:
  open-inventory:
    image: ghcr.io/eugeniobonifacio/open-inventory:latest
    restart: unless-stopped
    volumes:
      - ./data:/data

  caddy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - '80:80'
      - '443:443'
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config

volumes:
  caddy_data:
  caddy_config:
```

In the `Caddyfile`, use `reverse_proxy open-inventory:8080`.

## nginx

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name inventory.example.org;

    ssl_certificate     /etc/ssl/inventory/fullchain.pem;
    ssl_certificate_key /etc/ssl/inventory/privkey.pem;

    # Documents up to 50 MB.
    client_max_body_size 60m;

    # Optional login: htpasswd -c /etc/nginx/inventory.htpasswd alice
    # auth_basic "Open Inventory";
    # auth_basic_user_file /etc/nginx/inventory.htpasswd;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Import from URL and large backups.
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
        # Stream the backup zip instead of buffering it.
        proxy_buffering off;
    }
}

# Redirect plain HTTP to HTTPS.
server {
    listen 80;
    server_name inventory.example.org;
    return 301 https://$host$request_uri;
}
```

**HTTP only:** use a single `server` block with `listen 80;`, without the `ssl_*` lines and without
the redirect.

## Traefik (Docker labels)

```yaml
services:
  open-inventory:
    image: ghcr.io/eugeniobonifacio/open-inventory:latest
    restart: unless-stopped
    volumes:
      - ./data:/data
    labels:
      - traefik.enable=true
      - traefik.http.routers.inventory.rule=Host(`inventory.example.org`)
      - traefik.http.routers.inventory.entrypoints=websecure
      - traefik.http.routers.inventory.tls.certresolver=letsencrypt
      - traefik.http.services.inventory.loadbalancer.server.port=8080
      # Optional login (escape $ as $$ in Compose):
      # - traefik.http.middlewares.inventory-auth.basicauth.users=alice:$$2y$$05$$...
      # - traefik.http.routers.inventory.middlewares=inventory-auth
```

Traefik doesn't limit request body size by default. If your entrypoint uses
`respondingTimeouts.readTimeout`, keep it at 120 seconds or more.

## Checking the setup

- `https://inventory.example.org/api/health` returns `{"status":"ok", …}`.
- Uploading a large PDF (a few MB) works. A `413` means the body size limit is too low.
- _Manage → Lists → Data → Download full backup_ downloads completely. A truncated download means
  the read timeout is too short or buffering is on.
- Over HTTPS, the browser offers to install the app (on Android: menu → _Install app_).
