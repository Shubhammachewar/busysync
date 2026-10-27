'use strict';

const http = require('http');

/**
 * TallyClient handles low-level HTTP communication with TallyPrime / Tally.ERP 9.
 * Communicates over Tally's default XML/HTTP server interface (typically port 9000).
 */
class TallyClient {
  constructor(options = {}) {
    this.host = options.host || process.env.TALLY_HOST || '127.0.0.1';
    this.port = parseInt(options.port || process.env.TALLY_PORT || 9000, 10);
    this.timeout = options.timeout || 60000; // 60s default timeout
  }

  /**
   * Quick connection test / ping to verify TallyPrime is open and server mode is enabled
   * @returns {Promise<{online: boolean, message: string, latencyMs: number}>}
   */
  async testConnection() {
    const startTime = Date.now();
    const testXml = `<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Data</TYPE>
    <ID>List of Companies</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
      </STATICVARIABLES>
    </DESC>
  </BODY>
</ENVELOPE>`;

    try {
      const response = await this.sendXml(testXml, { timeout: 8000 });
      const latencyMs = Date.now() - startTime;
      const isXml = typeof response === 'string' && (response.includes('<ENVELOPE>') || response.includes('<RESPONSE>') || response.includes('<BODY>'));

      if (isXml) {
        return {
          online: true,
          message: 'TallyPrime is connected and responding.',
          latencyMs,
          host: this.host,
          port: this.port
        };
      }

      return {
        online: true,
        message: 'Tally port responded, but received unexpected response format.',
        latencyMs,
        host: this.host,
        port: this.port,
        rawPreview: String(response).slice(0, 150)
      };
    } catch (err) {
      const latencyMs = Date.now() - startTime;
      let friendlyMsg = err.message;

      if (err.code === 'ECONNREFUSED') {
        friendlyMsg = `Cannot connect to TallyPrime at ${this.host}:${this.port}. Please ensure TallyPrime is running and "TallyPrime acts as Server" is enabled on port ${this.port} (F1 -> Settings -> Connectivity).`;
      } else if (err.code === 'ETIMEDOUT' || err.code === 'ECONNRESET') {
        friendlyMsg = `Connection to TallyPrime timed out or was reset at ${this.host}:${this.port}.`;
      }

      return {
        online: false,
        message: friendlyMsg,
        code: err.code || 'CONNECTION_ERROR',
        latencyMs,
        host: this.host,
        port: this.port
      };
    }
  }

  /**
   * Sends raw XML to TallyPrime and returns the response string
   * @param {string} xmlPayload - XML string to send
   * @param {object} [customOptions] - Optional overrides (timeout, etc.)
   * @returns {Promise<string>}
   */
  sendXml(xmlPayload, customOptions = {}) {
    return new Promise((resolve, reject) => {
      const timeoutMs = customOptions.timeout || this.timeout;
      const payloadBuffer = Buffer.from(xmlPayload, 'utf8');

      const reqOptions = {
        hostname: this.host,
        port: this.port,
        path: '/',
        method: 'POST',
        headers: {
          'Content-Type': 'text/xml; charset=utf-8',
          'Content-Length': payloadBuffer.length,
          'Accept': 'text/xml'
        },
        timeout: timeoutMs
      };

      const req = http.request(reqOptions, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          // Tally usually sends UTF-8 or UTF-16LE. Detect BOM or use UTF-8.
          let text;
          if (buffer.length >= 2 && buffer[0] === 0xFF && buffer[1] === 0xFE) {
            text = buffer.toString('utf16le');
          } else if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
            text = buffer.slice(3).toString('utf8');
          } else {
            text = buffer.toString('utf8');
          }
          resolve(text);
        });
      });

      req.on('timeout', () => {
        req.destroy(new Error(`Tally request timed out after ${timeoutMs}ms`));
      });

      req.on('error', (err) => {
        reject(err);
      });

      req.write(payloadBuffer);
      req.end();
    });
  }
}

module.exports = TallyClient;
