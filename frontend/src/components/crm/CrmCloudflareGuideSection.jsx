import React, { useState } from 'react';

const CrmCloudflareGuideSection = () => {
  const [guideSection, setGuideSection] = useState('OPTION_1');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Guide Section Switcher Tabs */}
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
        {[
          { key: 'OPTION_1', label: '🌟 Option 1: Client Subdomain (*.busysync.in)' },
          { key: 'MULTI_CLIENT', label: '🏢 Multi-Client Architecture & Port Rules' },
          { key: 'CLOUDFLARE_ROUTES', label: '☁️ Cloudflare Zero Trust: Routes & Ingress' },
          { key: 'TROUBLESHOOTING', label: '🛠️ Error Codes & Solutions (502, 503, DNS Conflict)' }
        ].map(t => (
          <button
            key={t.key}
            type="button"
            onClick={() => setGuideSection(t.key)}
            className={`btn btn-sm ${guideSection === t.key ? 'btn-primary' : 'btn-ghost'}`}
            style={{
              borderRadius: 'var(--radius-sm)',
              fontSize: '0.75rem',
              fontWeight: guideSection === t.key ? 700 : 500
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Section 1: Option 1 Step-by-Step */}
      {guideSection === 'OPTION_1' && (
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.6', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
            Why Option 1 (*.busysync.in) is the Recommended Standard:
          </div>
          <div>
            You own the master domain <strong style={{ color: 'var(--accent-primary)' }}>busysync.in</strong>. With Option 1, every client store you install gets a professional, permanent SSL subdomain without buying new domains (e.g., <code style={{ color: 'var(--accent-primary)' }}>https://client1.busysync.in</code>, <code style={{ color: 'var(--accent-primary)' }}>https://patil-agro.busysync.in</code>).
          </div>
          <div style={{ background: 'var(--bg-tertiary)', padding: '0.9rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontWeight: 700, color: 'var(--accent-primary)', marginBottom: '0.4rem' }}>
              Step-by-Step Checklist to Onboard a New Client PC:
            </div>
            <ol style={{ margin: 0, paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <li>Log in to your master Cloudflare Dashboard at <a href="https://one.dash.cloudflare.com" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-primary)' }}>one.dash.cloudflare.com</a>.</li>
              <li>Go to <strong>Networks ➔ Tunnels</strong> and click <strong>Add a tunnel</strong>.</li>
              <li>Select <strong>Cloudflared</strong> connector, enter a name (e.g. <code>Client1-BusySync</code>), and click <strong>Save tunnel</strong>.</li>
              <li>Under <em>Install and run a connector</em>, copy the <strong>Tunnel Token</strong> string (starts with <code>eyJhIjoi...</code>).</li>
              <li>In the tunnel management page, open the <strong>Routes</strong> tab (or click <em>+ Add route</em>) and select <strong>Published application</strong>.</li>
              <li>Fill in the fields exactly:
                <ul style={{ marginTop: '0.2rem', paddingLeft: '1rem' }}>
                  <li><strong>Subdomain:</strong> Enter your client slug (e.g. <code>client1</code>)</li>
                  <li><strong>Domain:</strong> Select <code>busysync.in</code> from dropdown</li>
                  <li><strong>Path:</strong> Leave completely empty</li>
                  <li><strong>Service URL:</strong> <code style={{ color: 'var(--accent-success)' }}>http://localhost:3001</code> (HTTP scheme, port 3001)</li>
                </ul>
              </li>
              <li>Click <strong>Save hostname / Add route</strong>.</li>
              <li>On the client's PC, open BusySync ➔ <strong>Settings ➔ Domain &amp; Cloudflare Tunnel</strong>. Enter the subdomain, paste the token, and click <strong>Connect &amp; Lock</strong>!</li>
            </ol>
          </div>
        </div>
      )}

      {/* Section 2: Multi-Client Architecture */}
      {guideSection === 'MULTI_CLIENT' && (
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.6', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
            Understanding Multi-Client Architecture:
          </div>
          <div>
            Each client store runs its own independent instance of BusySync with a local SQLite database and Node.js server listening on <code style={{ color: 'var(--accent-primary)' }}>http://localhost:3001</code>.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem' }}>
            <div style={{ background: 'var(--bg-tertiary)', padding: '0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontWeight: 700, color: 'var(--accent-warning)', marginBottom: '0.25rem' }}>⚠️ One Domain = One Physical PC</div>
              <div>A single subdomain like <code>passbook.busysync.in</code> routes traffic to <strong>ONE PC at a time</strong>. Always give each client their own unique subdomain prefix!</div>
            </div>
            <div style={{ background: 'var(--bg-tertiary)', padding: '0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontWeight: 700, color: 'var(--accent-success)', marginBottom: '0.25rem' }}>⚡ Outbound-Only Security</div>
              <div>Cloudflare tunnels do <strong>NOT</strong> require public static IPs, port-forwarding on the client router, or opening firewall ports. The tunnel connects outbound securely.</div>
            </div>
            <div style={{ background: 'var(--bg-tertiary)', padding: '0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontWeight: 700, color: 'var(--accent-info)', marginBottom: '0.25rem' }}>🖥️ Host PC Power State</div>
              <div>BusySync serves live ledger balances directly from Busy ERP data on the host machine. The client's PC must remain on during shop hours.</div>
            </div>
          </div>
        </div>
      )}

      {/* Section 3: Cloudflare Routes & Ingress */}
      {guideSection === 'CLOUDFLARE_ROUTES' && (
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.6', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
            Navigating Cloudflare Zero Trust Ingress &amp; Routes:
          </div>
          <div style={{ background: 'var(--bg-tertiary)', padding: '0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontWeight: 700, color: 'var(--accent-primary)', marginBottom: '0.35rem' }}>Field Specifications:</div>
            <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              <li><strong>Route Type:</strong> Choose <strong>Published application</strong> (with the globe icon).</li>
              <li><strong>Subdomain:</strong> The client handle (e.g. <code>client1</code>). Lowercase, letters, numbers, and hyphens only.</li>
              <li><strong>Domain:</strong> Select <code>busysync.in</code> from dropdown.</li>
              <li><strong>Path:</strong> Leave blank (do not enter <code>/</code>).</li>
              <li><strong>Service URL:</strong> <code style={{ color: 'var(--accent-success)' }}>http://localhost:3001</code>. <span style={{ color: 'var(--accent-danger)' }}>Do NOT enter https://</span> because local server communication is plain HTTP; Cloudflare provides public HTTPS automatically.</li>
            </ul>
          </div>
        </div>
      )}

      {/* Section 4: Troubleshooting */}
      {guideSection === 'TROUBLESHOOTING' && (
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.6', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ background: 'var(--bg-tertiary)', padding: '0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
            <div style={{ fontWeight: 700, color: 'var(--accent-danger)', marginBottom: '0.2rem' }}>
              ❌ Error: "An A, AAAA, or CNAME record with that host already exists"
            </div>
            <div>
              <strong>Fix:</strong> Open your Cloudflare main dashboard ➔ Click your domain <code>busysync.in</code> ➔ <strong>DNS ➔ Records</strong>. Find and <strong>Delete</strong> the existing record for that subdomain. Then return to the Tunnel route modal and click <strong>Add route</strong> again.
            </div>
          </div>

          <div style={{ background: 'var(--bg-tertiary)', padding: '0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
            <div style={{ fontWeight: 700, color: 'var(--accent-warning)', marginBottom: '0.2rem' }}>
              ❌ Error: "HTTP 502 Bad Gateway" or "HTTP 503 Service Unavailable"
            </div>
            <div>
              <strong>Fix:</strong>
              <ol style={{ margin: '0.2rem 0 0 0', paddingLeft: '1.2rem' }}>
                <li>Ensure BusySync is running locally by checking if <code>http://localhost:3001</code> opens in a browser on that PC.</li>
                <li>Verify the Tunnel Route Service URL is set to <code style={{ color: 'var(--accent-success)' }}>http://localhost:3001</code>.</li>
                <li>Click the <strong>Restart</strong> button in Tunnel settings.</li>
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CrmCloudflareGuideSection;
