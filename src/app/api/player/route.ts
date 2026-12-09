import { NextRequest, NextResponse } from 'next/server';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeLocalBackdrop(raw: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.startsWith('/assets/')) {
    return trimmed.replace(/["'<>\\]/g, '');
  }
  return '';
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const provider = searchParams.get('provider')?.trim() || 'STREAM 01';
  const host = searchParams.get('host')?.trim() || 'vidy.st';
  const title = searchParams.get('title')?.trim() || 'FlickAdda Stream';
  const type = searchParams.get('type') === 'tv' ? 'tv' : 'movie';
  const id = searchParams.get('id')?.trim() || '0';
  const season = searchParams.get('season')?.trim() || '1';
  const episode = searchParams.get('episode')?.trim() || '1';
  const backdrop = sanitizeLocalBackdrop(searchParams.get('backdrop'));

  const subtitle =
    type === 'tv'
      ? `Season ${season} · Episode ${episode}`
      : `TMDB #${id} · HD Stream Preview`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — ${escapeHtml(provider)}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #06070c;
      color: #f7f7fb;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      user-select: none;
    }
    .stage {
      position: relative;
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: clamp(14px, 3vw, 28px);
      background: radial-gradient(circle at 50% 35%, rgba(124, 58, 237, 0.2), transparent 62%), #06070c;
    }
    .backdrop {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0.42;
      filter: saturate(1.05) contrast(1.05);
      transition: opacity 0.35s ease, transform 0.6s ease;
    }
    .stage.is-playing .backdrop {
      opacity: 0.28;
      transform: scale(1.02);
    }
    .scrim {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(0, 0, 0, 0.72) 0%, rgba(0, 0, 0, 0.36) 48%, rgba(0, 0, 0, 0.9) 100%);
      pointer-events: none;
    }
    .top-bar {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .provider-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 13px;
      border-radius: 999px;
      background: rgba(11, 13, 20, 0.84);
      border: 1px solid rgba(255, 255, 255, 0.16);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #f7f7fb;
    }
    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #7c3aed;
      box-shadow: 0 0 10px #a78bfa;
    }
    .host-tag {
      color: #a8adc0;
      font-weight: 500;
      text-transform: none;
      letter-spacing: 0.02em;
    }
    .state-badge {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #a8adc0;
      padding: 5px 11px;
      border-radius: 999px;
      background: rgba(11, 13, 20, 0.74);
      border: 1px solid rgba(255, 255, 255, 0.1);
    }
    .center-hero {
      position: relative;
      z-index: 2;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 12px;
      margin: auto 0;
    }
    .play-trigger {
      width: 72px;
      height: 72px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.26);
      background: rgba(124, 58, 237, 0.92);
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 14px 36px rgba(124, 58, 237, 0.45);
      transition: transform 0.2s ease, background-color 0.2s ease;
    }
    .play-trigger:hover {
      transform: scale(1.06);
      background: #8b5cf6;
    }
    .play-trigger svg {
      width: 30px;
      height: 30px;
      fill: currentColor;
    }
    .title {
      margin: 0;
      font-size: clamp(18px, 3vw, 30px);
      font-weight: 800;
      letter-spacing: -0.02em;
      max-width: 28ch;
      text-shadow: 0 2px 18px rgba(0, 0, 0, 0.8);
    }
    .sub {
      margin: 0;
      font-size: 13px;
      color: #c2c2cc;
      letter-spacing: 0.02em;
    }
    .controls {
      position: relative;
      z-index: 2;
      display: grid;
      gap: 10px;
    }
    .progress-track {
      position: relative;
      width: 100%;
      height: 5px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.18);
      cursor: pointer;
      overflow: hidden;
    }
    .progress-fill {
      width: 0%;
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #7c3aed, #a78bfa);
      transition: width 0.25s linear;
    }
    .control-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 12px;
      color: #c2c2cc;
    }
    .control-left {
      display: inline-flex;
      align-items: center;
      gap: 12px;
    }
    .mini-btn {
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(18, 21, 33, 0.85);
      color: #f7f7fb;
      border-radius: 999px;
      padding: 5px 12px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      cursor: pointer;
    }
    .mini-btn:hover {
      border-color: rgba(255, 255, 255, 0.36);
      background: rgba(24, 28, 44, 0.95);
    }
    .timecode {
      font-variant-numeric: tabular-nums;
      color: #a8adc0;
    }
  </style>
</head>
<body>
  <div id="stage" class="stage">
    ${backdrop ? `<img class="backdrop" src="${escapeHtml(backdrop)}" alt="" />` : ''}
    <div class="scrim"></div>

    <div class="top-bar">
      <div class="provider-pill">
        <span class="dot"></span>
        <span>${escapeHtml(provider)}</span>
        <span class="host-tag">· ${escapeHtml(host)}</span>
      </div>
      <div id="stateBadge" class="state-badge">Ready</div>
    </div>

    <div class="center-hero">
      <button id="playBtn" type="button" class="play-trigger" aria-label="Play or pause preview">
        <svg id="playIcon" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"></path></svg>
      </button>
      <h1 class="title">${escapeHtml(title)}</h1>
      <p class="sub">${escapeHtml(subtitle)}</p>
    </div>

    <div class="controls">
      <div id="track" class="progress-track" role="slider" aria-label="Preview timeline" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div id="fill" class="progress-fill"></div>
      </div>
      <div class="control-row">
        <div class="control-left">
          <button id="miniToggle" type="button" class="mini-btn">Play</button>
          <span id="timecode" class="timecode">00:00 / 02:15:00</span>
        </div>
        <span class="timecode">Local Sandbox Player</span>
      </div>
    </div>
  </div>

  <script>
    (function () {
      var stage = document.getElementById('stage');
      var playBtn = document.getElementById('playBtn');
      var miniToggle = document.getElementById('miniToggle');
      var playIcon = document.getElementById('playIcon');
      var stateBadge = document.getElementById('stateBadge');
      var fill = document.getElementById('fill');
      var track = document.getElementById('track');
      var timecode = document.getElementById('timecode');
      var totalSeconds = 8100;
      var elapsed = 0;
      var playing = false;
      var timer = null;

      function formatTime(sec) {
        var h = Math.floor(sec / 3600);
        var m = Math.floor((sec % 3600) / 60);
        var s = Math.floor(sec % 60);
        return [h, m, s].map(function (v) { return String(v).padStart(2, '0'); }).join(':');
      }

      function render() {
        var pct = Math.min(100, (elapsed / totalSeconds) * 100);
        fill.style.width = pct.toFixed(2) + '%';
        track.setAttribute('aria-valuenow', String(Math.round(pct)));
        timecode.textContent = formatTime(elapsed) + ' / ' + formatTime(totalSeconds);
        stage.classList.toggle('is-playing', playing);
        stateBadge.textContent = playing ? 'Playing' : (elapsed > 0 ? 'Paused' : 'Ready');
        miniToggle.textContent = playing ? 'Pause' : 'Play';
        playIcon.innerHTML = playing
          ? '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"></path>'
          : '<path d="M8 5v14l11-7z"></path>';
      }

      function toggle() {
        playing = !playing;
        if (playing && !timer) {
          timer = setInterval(function () {
            elapsed = (elapsed + 1) % totalSeconds;
            render();
          }, 1000);
        } else if (!playing && timer) {
          clearInterval(timer);
          timer = null;
        }
        render();
      }

      playBtn.addEventListener('click', toggle);
      miniToggle.addEventListener('click', toggle);
      track.addEventListener('click', function (ev) {
        var rect = track.getBoundingClientRect();
        var ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
        elapsed = Math.floor(ratio * totalSeconds);
        render();
      });

      render();
    })();
  </script>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
