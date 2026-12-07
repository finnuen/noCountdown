# Draws the extension icons into icons/. Run it again after changing the shape;
# the PNGs are build output, not something to edit by hand.
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'icons'
New-Item -ItemType Directory -Force -Path $out | Out-Null

$S = 512
$master = New-Object System.Drawing.Bitmap($S, $S, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($master)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::Transparent)

# rounded square, slightly darker towards the bottom right
$pad = 14
$r = 104
$rect = New-Object System.Drawing.Rectangle($pad, $pad, ($S - 2 * $pad), ($S - 2 * $pad))
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$d = 2 * $r
$path.AddArc($rect.X, $rect.Y, $d, $d, 180, 90)
$path.AddArc($rect.Right - $d, $rect.Y, $d, $d, 270, 90)
$path.AddArc($rect.Right - $d, $rect.Bottom - $d, $d, $d, 0, 90)
$path.AddArc($rect.X, $rect.Bottom - $d, $d, $d, 90, 90)
$path.CloseFigure()

$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $rect, [System.Drawing.Color]::FromArgb(255, 43, 48, 60), [System.Drawing.Color]::FromArgb(255, 18, 20, 26), 55)
$g.FillPath($bg, $path)

# clock face
$face = New-Object System.Drawing.Pen([System.Drawing.Color]::White, 30)
$face.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$face.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$g.DrawEllipse($face, 141, 141, 230, 230)

# hands
$hands = New-Object System.Drawing.Pen([System.Drawing.Color]::White, 30)
$hands.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$hands.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$g.DrawLine($hands, 256, 256, 256, 190)
$g.DrawLine($hands, 256, 256, 306, 290)

# the strike
$slash = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 255, 74, 74), 46)
$slash.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$slash.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$g.DrawLine($slash, 150, 374, 374, 150)

$g.Dispose()

foreach ($size in 128, 48, 32, 16) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $gs = [System.Drawing.Graphics]::FromImage($bmp)
    $gs.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $gs.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $gs.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $gs.DrawImage($master, 0, 0, $size, $size)
    $gs.Dispose()
    $bmp.Save((Join-Path $out "$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
}

$master.Dispose()
Write-Output "icons written: $out"
