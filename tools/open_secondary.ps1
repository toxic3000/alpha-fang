# Abre un programa y lo pasa al monitor secundario sin quitarle el foco a lo que tengas al frente.
# Uso: powershell -ExecutionPolicy Bypass -File tools\open_secondary.ps1 <ruta.exe>
param([Parameter(Mandatory)][string]$Exe)
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class W {
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
}
"@
$prev = [W]::GetForegroundWindow()
$screen = [System.Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary } | Select-Object -First 1
$p = Start-Process $Exe -PassThru -WindowStyle Minimized
for ($i = 0; $i -lt 50 -and $p.MainWindowHandle -eq 0; $i++) { Start-Sleep -Milliseconds 100; $p.Refresh() }
if ($screen -and $p.MainWindowHandle -ne 0) {
  $b = $screen.WorkingArea
  $w = [Math]::Min(1280, $b.Width); $h = [Math]::Min(820, $b.Height)
  # SWP_NOACTIVATE (0x10) | SWP_SHOWWINDOW (0x40)
  [W]::SetWindowPos($p.MainWindowHandle, [IntPtr]::Zero, $b.X + [int](($b.Width - $w) / 2), $b.Y + [int](($b.Height - $h) / 2), $w, $h, 0x50) | Out-Null
}
if ($prev -ne [IntPtr]::Zero) { [W]::SetForegroundWindow($prev) | Out-Null }
"pid=$($p.Id) monitor=$(if ($screen) { $screen.DeviceName } else { 'solo hay uno' })"
