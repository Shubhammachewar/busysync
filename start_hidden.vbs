Set WshShell = CreateObject("WScript.Shell")
Set FSO = CreateObject("Scripting.FileSystemObject")
currentDir = FSO.GetParentFolderName(WScript.ScriptFullName)

exePath = currentDir & "\BusySync.exe"
If FSO.FileExists(exePath) Then
    WshShell.Run """" & exePath & """ --tray", 0, False
Else
    WshShell.Run "cmd /c cd /d """ & currentDir & """ && node watchdog.js", 0, False
End If

Set WshShell = Nothing
Set FSO = Nothing
