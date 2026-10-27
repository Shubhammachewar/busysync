Add-Type -AssemblyName System.Drawing

$srcPng = "c:\Software\BusySync\frontend\public\pwa-512x512.png"
$assetsDir = "c:\Software\BusySync\assets"
if (!(Test-Path $assetsDir)) {
    New-Item -ItemType Directory -Path $assetsDir -Force | Out-Null
}

$origImg = [System.Drawing.Bitmap]::FromFile($srcPng)

# 1. Generate 55x55 WizardSmallImage.bmp (Header icon)
$smallBmp = New-Object System.Drawing.Bitmap 55, 55, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$gSmall = [System.Drawing.Graphics]::FromImage($smallBmp)
$gSmall.Clear([System.Drawing.Color]::FromArgb(255, 255, 255))
$gSmall.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gSmall.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$gSmall.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
# Draw logo with padding: 45x45 at (5, 5)
$gSmall.DrawImage($origImg, 5, 5, 45, 45)
$gSmall.Dispose()
$smallPath = Join-Path $assetsDir "wizard_small.bmp"
$smallBmp.Save($smallPath, [System.Drawing.Imaging.ImageFormat]::Bmp)
$smallBmp.Dispose()
Write-Output "Created: $smallPath"

# 2. Generate 164x314 WizardImage.bmp (Large Left Welcome Banner)
$largeBmp = New-Object System.Drawing.Bitmap 164, 314, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$gLarge = [System.Drawing.Graphics]::FromImage($largeBmp)
# Fill background with modern BusySync dark slate theme #0f172a
$darkBg = [System.Drawing.Color]::FromArgb(15, 23, 42)
$gLarge.Clear($darkBg)
$gLarge.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gLarge.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$gLarge.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

# Center a 120x120 logo in upper half
$logoSize = 120
$logoX = [int]((164 - $logoSize) / 2)
$logoY = 50
$gLarge.DrawImage($origImg, $logoX, $logoY, $logoSize, $logoSize)

# Draw subtle branding text
$fontTitle = New-Object System.Drawing.Font "Segoe UI", 12, ([System.Drawing.FontStyle]::Bold)
$fontSub = New-Object System.Drawing.Font "Segoe UI", 8, ([System.Drawing.FontStyle]::Regular)
$brushTitle = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
$brushSub = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(148, 163, 184))

$sf = New-Object System.Drawing.StringFormat
$sf.Alignment = [System.Drawing.StringAlignment]::Center

$gLarge.DrawString("BusySync ERP", $fontTitle, $brushTitle, 82, 185, $sf)
$gLarge.DrawString("Enterprise Edition", $fontSub, $brushSub, 82, 208, $sf)
$gLarge.DrawString("Automated Sync Suite", $fontSub, $brushSub, 82, 224, $sf)

$fontTitle.Dispose()
$fontSub.Dispose()
$brushTitle.Dispose()
$brushSub.Dispose()
$sf.Dispose()
$gLarge.Dispose()
$largePath = Join-Path $assetsDir "wizard_large.bmp"
$largeBmp.Save($largePath, [System.Drawing.Imaging.ImageFormat]::Bmp)
$largeBmp.Dispose()
Write-Output "Created: $largePath"

# 3. Generate multi-resolution PNGs for ICO building
$sizes = @(256, 128, 64, 48, 32, 16)
$pngStreams = @()

foreach ($sz in $sizes) {
    $resized = New-Object System.Drawing.Bitmap $sz, $sz, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($resized)
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.DrawImage($origImg, 0, 0, $sz, $sz)
    $g.Dispose()

    $ms = New-Object System.IO.MemoryStream
    $resized.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $resized.Dispose()
    
    $pngStreams += @{
        Size = $sz
        Bytes = $ms.ToArray()
    }
    $ms.Dispose()
}

$origImg.Dispose()

# Build valid Windows .ICO binary with multiple PNG resolution entries
$icoMs = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter $icoMs

# ICONDIR header: 0 (2 bytes), 1 (2 bytes), count (2 bytes)
$bw.Write([uint16]0)
$bw.Write([uint16]1)
$bw.Write([uint16]$pngStreams.Count)

$offset = 6 + (16 * $pngStreams.Count)

# Write Directory Entries
foreach ($item in $pngStreams) {
    $szByte = if ($item.Size -ge 256) { [byte]0 } else { [byte]$item.Size }
    $bw.Write($szByte) # Width
    $bw.Write($szByte) # Height
    $bw.Write([byte]0) # Color count
    $bw.Write([byte]0) # Reserved
    $bw.Write([uint16]1) # Planes
    $bw.Write([uint16]32) # Bpp
    $bw.Write([uint32]$item.Bytes.Length) # Image bytes length
    $bw.Write([uint32]$offset) # Offset
    $offset += $item.Bytes.Length
}

# Write Image Data (PNG streams)
foreach ($item in $pngStreams) {
    $bw.Write($item.Bytes)
}

$bw.Flush()
$icoBytes = $icoMs.ToArray()
$bw.Dispose()
$icoMs.Dispose()

# Save ICO to both assets and root directory
$icoPathAssets = Join-Path $assetsDir "BusySync.ico"
[System.IO.File]::WriteAllBytes($icoPathAssets, $icoBytes)
Write-Output "Created: $icoPathAssets ($($icoBytes.Length) bytes)"

$icoPathRoot = "c:\Software\BusySync\BusySync.ico"
[System.IO.File]::WriteAllBytes($icoPathRoot, $icoBytes)
Write-Output "Created: $icoPathRoot ($($icoBytes.Length) bytes)"

# Also copy high-res PNG logo to assets
Copy-Item $srcPng (Join-Path $assetsDir "BusySync_logo.png") -Force
Write-Output "Copied BusySync_logo.png to assets"
