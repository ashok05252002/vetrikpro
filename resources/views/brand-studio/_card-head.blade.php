<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0E1410">
<link rel="icon" href="/brand-assets/logos/vetrik-icon-green.svg" type="image/svg+xml">
<style>
    @font-face { font-family: 'League Spartan'; src: url('/brand-assets/fonts/LeagueSpartan-Bold.ttf') format('truetype'); font-weight: 700; font-display: swap; }
    @font-face { font-family: 'Inter'; src: url('/brand-assets/fonts/Inter-Regular.otf') format('opentype'); font-weight: 400; font-display: swap; }
    @font-face { font-family: 'Inter'; src: url('/brand-assets/fonts/Inter-SemiBold.otf') format('opentype'); font-weight: 600; font-display: swap; }
    :root { --green: #9AC456; --ink: #0E1410; --leaf: #627E3A; --moss: #5B6B57; --line: #D9E3CC; --mist: #F2F7EA; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Inter', system-ui, sans-serif; background: var(--mist); color: var(--ink); -webkit-font-smoothing: antialiased; }
    .wrap { max-width: 440px; margin: 0 auto; min-height: 100vh; background: #fff; display: flex; flex-direction: column; }
    header { background: var(--ink); padding: 28px 24px 84px; text-align: center; border-bottom: 6px solid var(--green); }
    header img { height: 34px; }
    .photo { width: 148px; height: 148px; border-radius: 50%; margin: -78px auto 0; border: 5px solid #fff; box-shadow: 0 0 0 3px var(--green); background: var(--mist); overflow: hidden; display: flex; align-items: center; justify-content: center; font-family: 'League Spartan', sans-serif; font-size: 52px; font-weight: 700; color: var(--leaf); }
    .photo { position: relative; }
    .photo img { width: 100%; height: 100%; object-fit: cover; }
    .photo img.placed { position: absolute; max-width: none; object-fit: fill; }
    main { padding: 18px 24px 28px; text-align: center; flex: 1; }
    h1 { font-family: 'League Spartan', sans-serif; font-weight: 700; font-size: 30px; line-height: 1.1; margin: 10px 0 6px; overflow-wrap: anywhere; }
    .role { color: var(--leaf); font-weight: 600; font-size: 16px; margin: 0; }
    .org { color: var(--moss); font-size: 13px; margin: 4px 0 0; }
    .actions { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-top: 26px; }
    .btn { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--line); background: #fff; color: var(--ink); font: 600 15px 'Inter', sans-serif; text-decoration: none; cursor: pointer; }
    .btn svg { width: 18px; height: 18px; flex: none; color: var(--leaf); }
    .btn.primary { grid-column: 1 / -1; background: var(--green); border-color: var(--green); }
    .btn.primary svg { color: var(--ink); }
    .details { margin-top: 26px; text-align: left; border-top: 1px solid var(--line); padding-top: 16px; font-size: 14px; line-height: 1.5; color: var(--moss); }
    .details b { color: var(--ink); font-weight: 600; }
    footer { font-size: 12px; color: var(--moss); text-align: center; padding: 16px; background: var(--mist); }
    .toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); background: var(--ink); color: #fff; padding: 10px 16px; border-radius: 10px; font-size: 14px; opacity: 0; transition: opacity .2s; pointer-events: none; }
    .toast.on { opacity: 1; }
</style>
