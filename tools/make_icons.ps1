# Генерирует иконки приложения (PWA, iOS, Android) из того же векторного
# логотипа, что нарисован в интерфейсе (webapp/js/ui.js, функция logo).
# Рисуется через System.Drawing — без браузера и без сторонних утилит.
#
#   powershell -ExecutionPolicy Bypass -File .\dragon_casino\tools\make_icons.ps1
param(
    [string]$Project = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$iconsDir = Join-Path $Project "webapp\icons"
$resDir = Join-Path $Project "mobile\android\res"
$iosDir = Join-Path $Project "mobile\ios\DragonLARP\Assets.xcassets\AppIcon.appiconset"
New-Item -ItemType Directory -Force -Path $iconsDir | Out-Null
New-Item -ItemType Directory -Force -Path $iosDir | Out-Null

$ink = [System.Drawing.Color]::FromArgb(255, 11, 11, 14)
$paper = [System.Drawing.Color]::FromArgb(255, 244, 244, 241)
$amber = [System.Drawing.Color]::FromArgb(255, 255, 176, 0)
$clear = [System.Drawing.Color]::FromArgb(0, 0, 0, 0)

function New-DragonPath {
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.StartFigure()
    $path.AddBezier(9, 27, 11, 16, 21, 11, 31, 14)
    $path.AddLine(31, 14, 38, 16)
    $path.AddLine(38, 16, 34, 21)
    $path.AddBezier(34, 21, 43, 23, 49, 31, 48, 39)
    $path.AddBezier(48, 39, 47, 49, 38, 55, 27, 54)
    $path.AddBezier(27, 54, 15, 53, 7, 44, 8, 32)
    $path.AddBezier(8, 32, 8, 29, 8.6, 28, 9, 27)
    $path.CloseFigure()
    return $path
}

function New-Polygon([object[]]$points) {
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddPolygon([System.Drawing.PointF[]]$points)
    return $path
}

function Add-Dragon($g, [bool]$WithDisc) {
    $brushInk = New-Object System.Drawing.SolidBrush($ink)
    $brushPaper = New-Object System.Drawing.SolidBrush($paper)
    $brushAmber = New-Object System.Drawing.SolidBrush($amber)

    try {
        if ($WithDisc) {
            $g.FillEllipse($brushInk, 0, 0, 64, 64)
        }
        $body = New-DragonPath
        $g.FillPath($brushPaper, $body)
        $body.Dispose()

        $horn1 = New-Polygon @(
            [System.Drawing.PointF]::new(18, 17),
            [System.Drawing.PointF]::new(15, 9),
            [System.Drawing.PointF]::new(25, 14)
        )
        $g.FillPath($brushPaper, $horn1)
        $horn1.Dispose()

        $horn2 = New-Polygon @(
            [System.Drawing.PointF]::new(31, 13),
            [System.Drawing.PointF]::new(33, 4),
            [System.Drawing.PointF]::new(39, 14)
        )
        $g.FillPath($brushPaper, $horn2)
        $horn2.Dispose()

        $g.FillEllipse($brushAmber, 37 - 8.4, 33 - 10.4, 16.8, 20.8)
        $g.FillEllipse($brushInk, 37 - 2.5, 33 - 8.4, 5, 16.8)

        $pen = New-Object System.Drawing.Pen($ink, 2.2)
        $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
        $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
        $smile = New-Object System.Drawing.Drawing2D.GraphicsPath
        $smile.AddBezier(22, 45, 25.5, 51, 32.5, 52.6, 37.5, 49.5)
        $g.DrawPath($pen, $smile)
        $smile.Dispose()
        $pen.Dispose()
    }
    finally {
        $brushInk.Dispose()
        $brushPaper.Dispose()
        $brushAmber.Dispose()
    }
}

function New-Icon {
    param(
        [string]$Path,
        [int]$Size,
        [double]$Scale,
        [bool]$WithDisc = $true,
        [bool]$Opaque = $true
    )
    $bitmap = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.Clear($(if ($Opaque) { $ink } else { $clear }))

        $logo = $Size * $Scale
        $offset = ($Size - $logo) / 2.0
        $g.TranslateTransform([float]$offset, [float]$offset)
        $g.ScaleTransform([float]($logo / 64.0), [float]($logo / 64.0))
        Add-Dragon $g $WithDisc
    }
    finally {
        $g.Dispose()
    }

    $parent = Split-Path -Parent $Path
    if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
    $bitmap.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bitmap.Dispose()
    Write-Host ("  {0,-72} {1,4}x{1}" -f (Split-Path -Leaf $Path), $Size)
}

Write-Host "PWA / iOS"
New-Icon -Path (Join-Path $iconsDir "icon-192.png") -Size 192 -Scale 0.92
New-Icon -Path (Join-Path $iconsDir "icon-512.png") -Size 512 -Scale 0.92
New-Icon -Path (Join-Path $iconsDir "icon-maskable-512.png") -Size 512 -Scale 0.74
New-Icon -Path (Join-Path $iconsDir "apple-touch-icon.png") -Size 180 -Scale 0.88
New-Icon -Path (Join-Path $iosDir "AppIcon-1024.png") -Size 1024 -Scale 0.86

Write-Host "Android launcher"
$densities = @(
    @{ Name = "mdpi"; Size = 48; Fore = 108 },
    @{ Name = "hdpi"; Size = 72; Fore = 162 },
    @{ Name = "xhdpi"; Size = 96; Fore = 216 },
    @{ Name = "xxhdpi"; Size = 144; Fore = 324 },
    @{ Name = "xxxhdpi"; Size = 192; Fore = 432 }
)
foreach ($d in $densities) {
    $dir = Join-Path $resDir ("mipmap-" + $d.Name)
    New-Icon -Path (Join-Path $dir "ic_launcher.png") -Size $d.Size -Scale 0.92
    New-Icon -Path (Join-Path $dir "ic_launcher_foreground.png") -Size $d.Fore -Scale (62.0 / 108.0) -WithDisc $false -Opaque $false
}

Write-Host "Готово."
