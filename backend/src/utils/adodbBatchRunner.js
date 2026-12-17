// ADODB Batch SQL Runner for Windows WSH / cscript (JScript)
// Executes multiple SQL statements in a single connection and single atomic transaction
!function() {
  function escapeStr(s) {
    if (!s) return '';
    return String(s)
      .split('\\').join('\\\\')
      .split('"').join('\\"')
      .split('\r').join('\\r')
      .split('\n').join('\\n');
  }

  function writeOut(count) {
    WScript.StdOut.Write('{"success":true,"count":' + count + '}');
  }

  function writeErr(err, lastSql) {
    var code = (err && err.number) ? err.number : -1;
    var desc = (err && err.description) ? err.description : String(err);
    var cleanMsg = escapeStr(desc);
    var cleanSql = escapeStr(lastSql || '');
    WScript.StdErr.Write('{"code":' + code + ',"message":"' + cleanMsg + '","failedSql":"' + cleanSql + '"}');
  }

  var conn = null;
  var inTrans = false;
  var currentSql = '';

  try {
    var rawInput = WScript.StdIn.ReadAll();
    if (!rawInput || rawInput.length === 0) {
      writeErr({ number: 1, description: 'Empty payload provided to batch runner' }, '');
      return;
    }

    // Fast, robust JScript JSON parsing
    var data = eval('(' + rawInput + ')');
    var connectionString = data.connection;
    var sqls = data.sqls || [];
    var useTransaction = (data.useTransaction !== false);

    conn = new ActiveXObject("ADODB.Connection");
    conn.CursorLocation = 3; // adUseClient
    conn.CommandTimeout = data.timeout || 45;
    conn.Mode = 16; // adModeShareDenyNone = 16 (permits concurrent shared access with BUSY without locking collisions)
    conn.Open(connectionString);

    if (useTransaction) {
      try {
        conn.BeginTrans();
        inTrans = true;
      } catch (transErr) {
        // Some OLEDB providers might not support BeginTrans, proceed without if needed
        inTrans = false;
      }
    }

    var executedCount = 0;
    for (var i = 0; i < sqls.length; i++) {
      currentSql = sqls[i];
      if (currentSql && typeof currentSql === 'string') {
        var trimmed = currentSql.replace(/^\s+|\s+$/g, '');
        if (trimmed.length > 0) {
          conn.Execute(trimmed);
          executedCount++;
        }
      }
    }

    if (inTrans) {
      conn.CommitTrans();
      inTrans = false;
    }

    try { conn.Close(); } catch (_) {}
    writeOut(executedCount);
  } catch (ex) {
    if (conn) {
      if (inTrans) {
        try { conn.RollbackTrans(); } catch (_) {}
      }
      try { conn.Close(); } catch (_) {}
    }
    writeErr(ex, currentSql);
  }
}();

