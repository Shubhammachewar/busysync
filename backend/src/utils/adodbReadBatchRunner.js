// ADODB Multi-Query Read Batch Runner for Windows WSH / cscript (JScript, //U UTF-16LE)
// Executes multiple SELECT queries inside ONE ADODB.Connection & single cscript.exe spawn.
// Supports per-query SQL fallback arrays and optional queries so schema differences resolve in-process.
!function() {
  "use strict";

  function isDateType(t) {
    return t === 7 || t === 64 || t === 133 || t === 134 || t === 135;
  }

  function isBinaryType(t) {
    return t === 128 || t === 204 || t === 205;
  }

  function readBinary(val) {
    var stream = new ActiveXObject("ADODB.Stream");
    stream.Type = 1;
    stream.Open();
    stream.Position = 0;
    stream.Write(val);
    stream.Position = 0;
    stream.Type = 2;
    var text = stream.ReadText();
    if (stream.State) stream.Close();
    return text;
  }

  function pad2(n) { return n < 10 ? "0" + n : String(n); }
  function pad3(n) { return n < 10 ? "00" + n : (n < 100 ? "0" + n : String(n)); }

  function formatIsoDate(d) {
    if (!isFinite(d.valueOf())) return null;
    return d.getUTCFullYear() + "-" +
      pad2(d.getUTCMonth() + 1) + "-" +
      pad2(d.getUTCDate()) + "T" +
      pad2(d.getUTCHours()) + ":" +
      pad2(d.getUTCMinutes()) + ":" +
      pad2(d.getUTCSeconds()) + "." +
      pad3(d.getUTCMilliseconds()) + "Z";
  }

  var escMap = {
    "\b": "\\b", "\t": "\\t", "\n": "\\n", "\f": "\\f", "\r": "\\r", '"': '\\"', "\\": "\\\\"
  };
  var escRe = /[\\"\u0000-\u001f\u007f-\u009f\u00ad\u0600-\u0604\u070f\u17b4\u17b5\u200c-\u200f\u2028-\u202f\u2060-\u206f\ufeff\ufff0-\uffff]/g;

  function jsonStr(s) {
    escRe.lastIndex = 0;
    if (!escRe.test(s)) return '"' + s + '"';
    return '"' + s.replace(escRe, function(ch) {
      var mapped = escMap[ch];
      if (mapped) return mapped;
      return "\\u" + ("0000" + ch.charCodeAt(0).toString(16)).slice(-4);
    }) + '"';
  }

  function stringifyJson(val) {
    if (val === null || val === undefined) return "null";
    var t = typeof val;
    if (t === "string") return jsonStr(val);
    if (t === "number") return isFinite(val) ? String(val) : "null";
    if (t === "boolean") return String(val);
    if (val instanceof Date) {
      var iso = formatIsoDate(val);
      return iso === null ? "null" : jsonStr(iso);
    }
    if (Object.prototype.toString.call(val) === "[object Array]") {
      var parts = [];
      for (var i = 0; i < val.length; i++) {
        parts.push(stringifyJson(val[i]));
      }
      return "[" + parts.join(",") + "]";
    }
    var kv = [];
    for (var k in val) {
      if (Object.prototype.hasOwnProperty.call(val, k) && val[k] !== undefined) {
        kv.push(jsonStr(k) + ":" + stringifyJson(val[k]));
      }
    }
    return "{" + kv.join(",") + "}";
  }

  function fetchRecordset(rs) {
    var rows = [];
    if (!rs || !rs.State || (rs.BOF && rs.EOF)) return rows;
    var fields = rs.Fields;
    var count = fields.Count;
    if (!count) return rows;

    // Cache field descriptors once per recordset instead of per row
    var meta = [];
    for (var i = 0; i < count; i++) {
      var f = fields.Item(i);
      meta.push({ field: f, name: f.Name, type: f.Type });
    }

    rs.MoveFirst();
    while (!rs.EOF) {
      var row = {};
      for (var j = 0; j < count; j++) {
        var m = meta[j];
        var v = m.field.Value;
        if (v !== null && v !== undefined) {
          if (isDateType(m.type)) v = new Date(v);
          else if (isBinaryType(m.type)) v = readBinary(v);
        }
        row[m.name] = v;
      }
      rows.push(row);
      rs.MoveNext();
    }
    return rows;
  }

  function closeQuiet(obj) {
    try { if (obj && obj.State) obj.Close(); } catch (_) {}
  }

  function writeErr(err, lastSql) {
    var code = (err && err.number) ? err.number : -1;
    var desc = (err && err.description) ? err.description : String(err);
    WScript.StdErr.Write(stringifyJson({
      code: code,
      message: desc || "ADODB read error",
      failedSql: lastSql || ""
    }));
  }

  var conn = null;
  var currentSql = "";

  try {
    var rawInput = WScript.StdIn.ReadAll();
    if (!rawInput || rawInput.length === 0) {
      writeErr({ number: 1, description: "Empty payload provided to read batch runner" }, "");
      return;
    }

    var data = eval("(" + rawInput + ")");
    var queries = data.queries || [];

    conn = new ActiveXObject("ADODB.Connection");
    conn.CursorLocation = 3; // adUseClient
    conn.CommandTimeout = data.timeout || 45;
    conn.Mode = 16; // adModeShareDenyNone
    conn.Open(data.connection);

    var results = {};
    var errors = {};

    for (var qi = 0; qi < queries.length; qi++) {
      var q = queries[qi];
      var key = q.key || ("q" + qi);
      var candidates = [];
      if (q.sql) candidates.push(q.sql);
      if (q.fallbacks && q.fallbacks.length) {
        for (var fi = 0; fi < q.fallbacks.length; fi++) {
          if (q.fallbacks[fi]) candidates.push(q.fallbacks[fi]);
        }
      }

      var succeeded = false;
      var lastQErr = null;

      for (var ci = 0; ci < candidates.length; ci++) {
        var sql = candidates[ci];
        currentSql = sql;
        var rs = new ActiveXObject("ADODB.Recordset");
        try {
          rs.Open(sql, conn, 0, 1); // adOpenForwardOnly, adLockReadOnly
          results[key] = fetchRecordset(rs);
          closeQuiet(rs);
          succeeded = true;
          break;
        } catch (qErr) {
          closeQuiet(rs);
          lastQErr = qErr;
        }
      }

      if (!succeeded) {
        if (q.optional) {
          results[key] = [];
          errors[key] = (lastQErr && lastQErr.description) ? lastQErr.description : String(lastQErr);
        } else {
          throw lastQErr;
        }
      }
    }

    closeQuiet(conn);
    WScript.StdOut.Write(stringifyJson({ results: results, errors: errors }));
  } catch (ex) {
    closeQuiet(conn);
    writeErr(ex, currentSql);
  }
}();
