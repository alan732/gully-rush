import {
  AUDIO_EVENT_LIST,
  CHARACTER_LIST,
  CHARACTERS,
  COSMETIC_OPTIONS,
  DISTRICT,
  GAME_MODE_LIST,
  GAME_MODES,
  HELMET_OPTIONS,
  PAINT_SWATCHES,
  POWER_UPS,
  SCOOTER_LIST,
  SCOOTERS,
  sanitizeRoomCode,
  type AudioEventId,
  type CharacterId,
  type CosmeticId,
  type EnvironmentPreset,
  type GameModeId,
  type GullyGameState,
  type HelmetId,
  type MatchResultRow,
  type PlayerProfile,
  type ScooterId,
  type TrafficDensity,
} from '@gully-rush/shared';
import type { GameEngine, HudSnapshot } from '../core/GameEngine';
import { ICONS } from './icons';

type Screen =
  | 'menu'
  | 'modes'
  | 'garage'
  | 'lobby'
  | 'hud'
  | 'results';

type OverlayModal = 'none' | 'audio' | 'studio' | 'pause';

const PROFILE_KEY = 'gully_rush_profile_v1';

export class UIManager {
  private root: HTMLElement;
  private screen: Screen = 'menu';
  private modal: OverlayModal = 'none';
  private profile: PlayerProfile;
  private selectedMode: GameModeId = 'parcel_wars';
  private aiCount = 3;
  private serverOnline = false;
  private lobbyState: GullyGameState | null = null;
  private lobbyError = '';
  private lobbyRoomCode = '';
  private resultsRows: MatchResultRow[] = [];
  private resultsMode: GameModeId = 'parcel_wars';
  private noticeText = '';
  private studioMessage: { kind: 'error' | 'info'; text: string } | null = null;
  private studioEvent: AudioEventId = 'parcel_steal';
  private minimapCanvas: HTMLCanvasElement | null = null;
  private captionText = '';
  private captionTimer: number | null = null;
  private lastHudSnap: HudSnapshot | null = null;

  constructor(private container: HTMLElement, private engine: GameEngine) {
    this.root = container;
    this.profile = this.loadProfile();
    this.engine.audio.setCaptionCallback((caption, speaker) => {
      this.showCaption(speaker ? `${speaker}: "${caption}"` : `"${caption}"`);
    });
    this.engine.bindCallbacks({
      onHudUpdate: (snap) => this.updateHud(snap),
      onMatchResults: (rows, mode) => {
        this.resultsRows = rows;
        this.resultsMode = mode;
        this.screen = 'results';
        this.modal = 'none';
        this.render();
      },
      onLobbyState: (state) => {
        this.lobbyState = state;
        this.lobbyRoomCode = state.roomCode;
        if (this.screen !== 'lobby') {
          this.screen = 'lobby';
        }
        this.render();
      },
      onPauseToggle: (paused) => {
        this.modal = paused ? 'pause' : 'none';
        this.render();
      },
      onDisconnect: (msg) => {
        this.noticeText = msg;
        this.screen = 'menu';
        this.modal = 'none';
        this.render();
      },
    });
    this.checkHealth();
    this.render();
  }

  get initialProfile(): PlayerProfile {
    return this.profile;
  }

  private loadProfile(): PlayerProfile {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (raw) {
        return JSON.parse(raw) as PlayerProfile;
      }
    } catch {
      // ignore
    }
    return {
      name: 'Bunty Racer',
      characterId: 'bunty',
      scooterId: 'chai_express',
      paintHex: '#F59E0B',
      helmetId: 'open_face',
      cosmeticId: 'marigold_garland',
    };
  }

  private saveProfile() {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(this.profile));
    } catch {
      // ignore
    }
    this.engine.updateLocalProfile(this.profile);
  }

  private async checkHealth() {
    this.serverOnline = await this.engine.network.checkServerHealth();
    if (this.screen === 'menu' || this.screen === 'lobby') {
      const dot = this.root.querySelector('#server-dot');
      const label = this.root.querySelector('#server-status-label');
      if (dot) dot.classList.toggle('online', this.serverOnline);
      if (label) label.textContent = this.serverOnline ? 'Multiplayer server online' : 'Multiplayer server offline (Solo ready)';
    }
  }

  private clickSfx() {
    void this.engine.audio.ensureUnlocked().then(() => {
      void this.engine.audio.playSfx('ui', '/audio/ui/click.mp3', 0.55);
    });
  }

  private showCaption(text: string) {
    this.captionText = text;
    const el = this.root.querySelector('#caption-strip');
    if (el) {
      el.textContent = text;
      el.classList.add('show');
    }
    if (this.captionTimer !== null) window.clearTimeout(this.captionTimer);
    this.captionTimer = window.setTimeout(() => {
      const strip = this.root.querySelector('#caption-strip');
      if (strip) strip.classList.remove('show');
      this.captionText = '';
    }, 3200);
  }

  private formatTime(sec: number): string {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private render() {
    let html = '';
    if (this.screen === 'menu') html = this.renderMenu();
    else if (this.screen === 'modes') html = this.renderModeSelector();
    else if (this.screen === 'garage') html = this.renderGarage();
    else if (this.screen === 'lobby') html = this.renderLobby();
    else if (this.screen === 'hud') html = this.renderHudShell();
    else if (this.screen === 'results') html = this.renderResults();

    if (this.modal === 'pause') html += this.renderPauseModal();
    if (this.modal === 'audio') html += this.renderAudioModal();
    if (this.modal === 'studio') html += this.renderStudioModal();

    this.root.innerHTML = html;
    this.engine.setGarageCamera(this.screen === 'garage');
    this.bindEvents();
    if (this.screen === 'hud') {
      this.minimapCanvas = this.root.querySelector('#minimap-canvas');
      if (this.lastHudSnap) this.updateHud(this.lastHudSnap);
    }
  }

  private renderMenu(): string {
    return `
      <div class="overlay-screen">
        <div class="menu-shell">
          <div class="brand-card">
            <div class="brand-badge">${ICONS.scooter} Masala Chowk District</div>
            <h1 class="brand-title">GULLY RUSH</h1>
            <p class="brand-sub">Drift through busy Indian bazaar alleys, steal rival parcels, launch Diwali rockets, and trigger reactive Hinglish street reactions.</p>
            ${this.noticeText ? `<div class="error-inline">${this.escapeHtml(this.noticeText)}</div>` : ''}
            <div class="menu-actions">
              <button class="btn btn-primary btn-lg" id="btn-play-solo">${ICONS.play} Play Solo</button>
              <button class="btn btn-green" id="btn-open-mp">${ICONS.users} Multiplayer Lobby</button>
              <div class="menu-row">
                <button class="btn btn-sm" id="btn-open-garage">${ICONS.scooter} Garage</button>
                <button class="btn btn-sm" id="btn-open-modes">${ICONS.box} Modes</button>
              </div>
              <div class="menu-row">
                <button class="btn btn-sm" id="btn-open-audio">${ICONS.volume} Audio</button>
                <button class="btn btn-sm" id="btn-open-studio">${ICONS.mic} Dialogue Studio</button>
              </div>
            </div>
            <div class="status-pill">
              <span class="status-dot ${this.serverOnline ? 'online' : ''}" id="server-dot"></span>
              <span id="server-status-label">${this.serverOnline ? 'Multiplayer server online' : 'Multiplayer server offline (Solo ready)'}</span>
            </div>
          </div>
          <div></div>
        </div>
      </div>
    `;
  }

  private renderModeSelector(): string {
    const cards = GAME_MODE_LIST.map(
      (m) => `
      <button class="choice-card ${this.selectedMode === m.id ? 'selected' : ''}" data-mode="${m.id}">
        <div class="choice-title" style="color:${m.accentHex}">${this.escapeHtml(m.name)}</div>
        <div class="choice-desc">${this.escapeHtml(m.shortDesc)}</div>
        <div class="caption-line mono" style="font-size:12px;color:#fde68a">${m.durationSec}s · ${this.escapeHtml(m.rules)}</div>
      </button>
    `
    ).join('');
    return `
      <div class="overlay-screen overlay-backdrop">
        <div class="panel modal-card panel-gold">
          <div class="modal-header">
            <h2 class="modal-title">Choose Game Mode</h2>
            <button class="btn btn-sm" id="btn-back-menu">${ICONS.arrowLeft} Back</button>
          </div>
          <div class="grid-2">${cards}</div>
          <div class="grid-2">
            <label class="field-label">
              Environment & Weather
              <select class="select" id="select-env-preset">
                <option value="day" ${this.engine.environment === 'day' ? 'selected' : ''}>Daytime Sunny</option>
                <option value="evening" ${this.engine.environment === 'evening' ? 'selected' : ''}>Evening Golden Hour</option>
                <option value="night" ${this.engine.environment === 'night' ? 'selected' : ''}>Night Streetlamps</option>
                <option value="rain" ${this.engine.environment === 'rain' ? 'selected' : ''}>Monsoon Rain (Wet Roads)</option>
              </select>
            </label>
            <label class="field-label">
              Traffic Density
              <select class="select" id="select-traffic-density">
                <option value="low" ${this.engine.trafficDensity === 'low' ? 'selected' : ''}>Low Traffic</option>
                <option value="normal" ${this.engine.trafficDensity === 'normal' ? 'selected' : ''}>Normal Bazaar</option>
                <option value="heavy" ${this.engine.trafficDensity === 'heavy' ? 'selected' : ''}>Heavy Rush Hour</option>
              </select>
            </label>
          </div>
          <div class="slider-row" style="grid-template-columns:160px 1fr 40px">
            <span>AI Opponents</span>
            <input type="range" id="input-ai-count" min="0" max="5" value="${this.aiCount}" />
            <span class="mono" id="ai-count-val">${this.aiCount}</span>
          </div>
          <div class="menu-row">
            <button class="btn btn-primary" id="btn-start-solo-mode">${ICONS.play} Start Solo Match</button>
            <button class="btn btn-green" id="btn-create-from-modes">${ICONS.users} Host Private Room</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderGarage(): string {
    const scooter = SCOOTERS[this.profile.scooterId] ?? SCOOTERS.chai_express;
    const speedPct = Math.round((scooter.maxSpeed / 35) * 100);
    const accelPct = Math.round((scooter.accel / 26) * 100);
    const hpPct = Math.round((scooter.maxHp / 140) * 100);

    return `
      <div class="overlay-screen" style="justify-content:flex-end;align-items:center;">
        <div class="panel modal-card panel-gold" style="max-width:520px;margin-right:16px;">
          <div class="modal-header">
            <h2 class="modal-title">Garage & Rider</h2>
            <button class="btn btn-sm" id="btn-back-menu">${ICONS.arrowLeft} Done</button>
          </div>

          <label class="field-label">
            Rider Name
            <input class="input" id="input-player-name" maxlength="18" value="${this.escapeHtml(this.profile.name)}" placeholder="Enter rider name" />
          </label>

          <div>
            <div class="field-label" style="margin-bottom:8px;">Character</div>
            <div class="grid-2">
              ${CHARACTER_LIST.map(
                (c) => `
                <button class="choice-card ${this.profile.characterId === c.id ? 'selected' : ''}" data-char="${c.id}" style="padding:10px;">
                  <div class="choice-title" style="font-size:14px;">${this.escapeHtml(c.name)}</div>
                  <div class="choice-desc">${this.escapeHtml(c.nickname)}</div>
                </button>
              `
              ).join('')}
            </div>
          </div>

          <div>
            <div class="field-label" style="margin-bottom:8px;">Scooter</div>
            <div class="grid-2">
              ${SCOOTER_LIST.map(
                (s) => `
                <button class="choice-card ${this.profile.scooterId === s.id ? 'selected' : ''}" data-scooter="${s.id}" style="padding:10px;">
                  <div class="choice-title" style="font-size:14px;">${this.escapeHtml(s.name)}</div>
                  <div class="choice-desc">${this.escapeHtml(s.tagline)}</div>
                </button>
              `
              ).join('')}
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;margin-top:10px;">
              <div class="slider-row" style="grid-template-columns:100px 1fr 36px;font-size:12px;">
                <span>Top Speed</span>
                <div class="stat-bar"><div class="stat-fill" style="width:${speedPct}%"></div></div>
                <span class="mono">${speedPct}</span>
              </div>
              <div class="slider-row" style="grid-template-columns:100px 1fr 36px;font-size:12px;">
                <span>Pickup</span>
                <div class="stat-bar"><div class="stat-fill" style="width:${accelPct}%;background:#16a34a"></div></div>
                <span class="mono">${accelPct}</span>
              </div>
              <div class="slider-row" style="grid-template-columns:100px 1fr 36px;font-size:12px;">
                <span>Strength</span>
                <div class="stat-bar"><div class="stat-fill" style="width:${hpPct}%;background:#0ea5e9"></div></div>
                <span class="mono">${hpPct}</span>
              </div>
            </div>
          </div>

          <div>
            <div class="field-label" style="margin-bottom:8px;">Paint Color</div>
            <div class="swatch-row">
              ${PAINT_SWATCHES.map(
                (sw) => `
                <button class="swatch ${this.profile.paintHex.toUpperCase() === sw.hex.toUpperCase() ? 'selected' : ''}" data-paint="${sw.hex}" style="background:${sw.hex}" title="${sw.name}" aria-label="${sw.name}"></button>
              `
              ).join('')}
            </div>
          </div>

          <div class="grid-2">
            <label class="field-label">
              Headgear
              <select class="select" id="select-helmet">
                ${HELMET_OPTIONS.map((h) => `<option value="${h.id}" ${this.profile.helmetId === h.id ? 'selected' : ''}>${h.name}</option>`).join('')}
              </select>
            </label>
            <label class="field-label">
              Scooter Accessory
              <select class="select" id="select-cosmetic">
                ${COSMETIC_OPTIONS.map((c) => `<option value="${c.id}" ${this.profile.cosmeticId === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
              </select>
            </label>
          </div>

          <div class="menu-row">
            <button class="btn btn-sm" id="btn-preview-char-voice">${ICONS.volume} Preview Voice</button>
            <button class="btn btn-primary btn-sm" id="btn-garage-play">${ICONS.play} Ride Now</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderLobby(): string {
    const inRoom = Boolean(this.engine.network.room && this.lobbyState);
    if (!inRoom) {
      return `
        <div class="overlay-screen overlay-backdrop">
          <div class="panel modal-card panel-gold" style="max-width:560px;">
            <div class="modal-header">
              <h2 class="modal-title">Multiplayer Lobby</h2>
              <button class="btn btn-sm" id="btn-back-menu">${ICONS.arrowLeft} Back</button>
            </div>
            <p class="choice-desc" style="font-size:14px;color:var(--cream)">Create a private room and share the 5 character code with up to 6 players across any computer or browser on your server.</p>
            ${this.lobbyError ? `<div class="error-inline">${this.escapeHtml(this.lobbyError)}</div>` : ''}
            <div class="grid-2">
              <label class="field-label">
                Game Mode
                <select class="select" id="mp-mode-select">
                  ${GAME_MODE_LIST.map((m) => `<option value="${m.id}" ${this.selectedMode === m.id ? 'selected' : ''}>${m.name}</option>`).join('')}
                </select>
              </label>
              <label class="field-label">
                AI Fill Bots
                <select class="select" id="mp-ai-select">
                  ${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${this.aiCount === n ? 'selected' : ''}>${n} ${n === 1 ? 'Bot' : 'Bots'}</option>`).join('')}
                </select>
              </label>
            </div>
            <button class="btn btn-green btn-lg" id="btn-create-room">${ICONS.users} Create Private Room</button>
            <div style="border-top:1px solid var(--border);padding-top:16px;display:flex;flex-direction:column;gap:12px;">
              <label class="field-label">
                Join Existing Room by Code
                <input class="input mono code-input" id="input-room-code" maxlength="6" placeholder="AB12C" />
              </label>
              <button class="btn btn-primary" id="btn-join-room">Join Room</button>
            </div>
            <div class="caption-line mono" style="font-size:11px;color:var(--muted);">Server: ${this.escapeHtml(this.engine.network.serverUrl)}</div>
          </div>
        </div>
      `;
    }

    const st = this.lobbyState!;
    const isHost = st.hostSessionId === this.engine.network.sessionId;
    const players = Array.from(st.players.values());
    return `
      <div class="overlay-screen overlay-backdrop">
        <div class="panel modal-card panel-gold" style="max-width:640px;">
          <div class="modal-header">
            <h2 class="modal-title">Room Ready</h2>
            <button class="btn btn-sm btn-danger" id="btn-leave-room">Leave Room</button>
          </div>
          <div class="room-code-box">
            <div>
              <div style="font-size:12px;color:var(--muted);">SHARE ROOM CODE</div>
              <div class="room-code-text mono">${this.escapeHtml(this.lobbyRoomCode || st.roomCode)}</div>
            </div>
            <button class="btn btn-sm" id="btn-copy-code">${ICONS.copy} Copy Code</button>
          </div>
          <div class="roster-list">
            ${players
              .map(
                (p) => `
              <div class="roster-row">
                <div style="display:flex;align-items:center;gap:10px;">
                  <span style="width:14px;height:14px;border-radius:4px;background:${p.paintHex};border:1px solid #fff;"></span>
                  <span style="font-weight:600;">${this.escapeHtml(p.name)}</span>
                  ${p.id === st.hostSessionId ? '<span class="btn-xs" style="background:var(--marigold);color:#181818;">HOST</span>' : ''}
                  ${p.id === this.engine.network.sessionId ? '<span class="btn-xs" style="background:var(--bg-4);color:#fde68a;">YOU</span>' : ''}
                </div>
                <span class="mono" style="font-size:12px;color:#86efac;">${p.connected ? (p.ready ? 'READY' : 'WAITING') : 'RECONNECTING'}</span>
              </div>
            `
              )
              .join('')}
          </div>
          ${
            isHost
              ? `
            <div class="grid-2">
              <label class="field-label">
                Match Mode
                <select class="select" id="lobby-mode-select">
                  ${GAME_MODE_LIST.map((m) => `<option value="${m.id}" ${st.mode === m.id ? 'selected' : ''}>${m.name}</option>`).join('')}
                </select>
              </label>
              <label class="field-label">
                Fill With AI Bots
                <select class="select" id="lobby-ai-select">
                  ${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${st.aiCount === n ? 'selected' : ''}>${n} ${n === 1 ? 'Bot' : 'Bots'}</option>`).join('')}
                </select>
              </label>
            </div>
            <button class="btn btn-primary btn-lg" id="btn-host-start">${ICONS.play} Start Match</button>
          `
              : `<div class="info-inline">Waiting for the host to launch the match in ${this.escapeHtml(GAME_MODES[st.mode as GameModeId]?.name ?? st.mode)}.</div>`
          }
        </div>
      </div>
    `;
  }

  private renderHudShell(): string {
    return `
      <div class="hud-layer">
        <div class="hud-top-left">
          <div class="minimap-wrap">
            <canvas id="minimap-canvas" width="140" height="140"></canvas>
          </div>
        </div>

        <div class="hud-top-center">
          <div class="timer-pill">
            <span class="mono" id="hud-mode-label" style="font-size:12px;color:var(--marigold);font-weight:700;">PARCEL WARS</span>
            <span class="timer-val mono" id="hud-timer">02:30</span>
            <span class="mono" id="hud-room-pill" style="font-size:12px;color:#86efac;display:none;"></span>
          </div>
          <div class="announcement-banner" id="hud-announcement" style="display:none;"></div>
        </div>

        <div class="hud-top-right">
          <div style="display:flex;gap:8px;pointer-events:auto;">
            <button class="btn btn-xs" id="btn-hud-audio" aria-label="Audio settings">${ICONS.volume}</button>
            <button class="btn btn-xs" id="btn-hud-pause" aria-label="Pause">${ICONS.pause}</button>
          </div>
          <div class="leaderboard-card" id="hud-leaderboard"></div>
        </div>

        <div class="hud-bottom-left">
          <div class="parcel-pill" id="hud-parcel-pill" style="display:none;">
            <span id="hud-parcel-arrow" style="display:inline-flex;color:var(--marigold);">${ICONS.arrowUp}</span>
            <div>
              <div style="font-size:12px;font-weight:700;color:#86efac;" id="hud-parcel-name">Hot Tiffin</div>
              <div class="mono" style="font-size:11px;color:var(--cream);" id="hud-parcel-dist">Station Road · 42m</div>
            </div>
          </div>
          <div class="powerup-slot" id="hud-powerup-slot">
            <span style="color:var(--marigold);">${ICONS.bolt}</span>
            <div>
              <div style="font-size:12px;font-weight:600;" id="hud-powerup-name">No Power Up</div>
              <div style="font-size:11px;color:var(--muted);" id="hud-powerup-hint">Drive over glowing nodes</div>
            </div>
          </div>
        </div>

        <div class="hud-bottom-right">
          <div class="speed-card">
            <div style="display:flex;align-items:baseline;justify-content:space-between;">
              <span class="speed-val mono" id="hud-speed">0</span>
              <span class="mono" style="font-size:12px;color:var(--muted);" id="hud-surface">KM/H</span>
            </div>
            <div class="stat-bar"><div class="stat-fill" id="hud-hp-fill" style="width:100%;background:#22c55e;"></div></div>
            <div class="stat-bar" style="height:6px;"><div class="stat-fill" id="hud-boost-fill" style="width:100%;background:#facc15;"></div></div>
            <div class="mono" id="hud-perf" style="font-size:10px;color:#a8a29e;display:none;">60 FPS</div>
          </div>
          <div class="key-hints mono">WASD Drive · Space Drift · C Hop · Shift Boost · F Punch · E Item · Q Horn · F3 Stats</div>
        </div>

        <div class="caption-strip" id="caption-strip">${this.escapeHtml(this.captionText)}</div>

        <div class="countdown-overlay" id="hud-countdown" style="display:none;">
          <div class="countdown-text mono" id="hud-countdown-text">3</div>
        </div>

        <div class="mobile-controls">
          <div class="touch-joystick" id="touch-joystick"><div class="touch-knob" id="touch-knob"></div></div>
          <div class="touch-btns">
            <button class="touch-btn accent" id="touch-punch">${ICONS.fist}<span>PUNCH</span></button>
            <button class="touch-btn primary" id="touch-item">${ICONS.bolt}<span>ITEM</span></button>
            <button class="touch-btn" id="touch-drift"><span>DRIFT</span></button>
            <button class="touch-btn primary" id="touch-boost"><span>BOOST</span></button>
          </div>
        </div>
      </div>
    `;
  }

  private renderPauseModal(): string {
    return `
      <div class="overlay-screen overlay-backdrop">
        <div class="panel modal-card panel-gold" style="max-width:420px;">
          <div class="modal-header">
            <h2 class="modal-title">Paused</h2>
          </div>
          <button class="btn btn-primary" id="btn-resume">${ICONS.play} Resume Ride</button>
          <div class="grid-2">
            <select class="select" id="pause-env-select" aria-label="Weather preset">
              <option value="day" ${this.engine.environment === 'day' ? 'selected' : ''}>Daytime</option>
              <option value="evening" ${this.engine.environment === 'evening' ? 'selected' : ''}>Evening</option>
              <option value="night" ${this.engine.environment === 'night' ? 'selected' : ''}>Night</option>
              <option value="rain" ${this.engine.environment === 'rain' ? 'selected' : ''}>Monsoon Rain</option>
            </select>
            <select class="select" id="pause-traffic-select" aria-label="Traffic density">
              <option value="low" ${this.engine.trafficDensity === 'low' ? 'selected' : ''}>Low Traffic</option>
              <option value="normal" ${this.engine.trafficDensity === 'normal' ? 'selected' : ''}>Normal Traffic</option>
              <option value="heavy" ${this.engine.trafficDensity === 'heavy' ? 'selected' : ''}>Heavy Traffic</option>
            </select>
          </div>
          <button class="btn btn-sm" id="btn-open-audio-modal">${ICONS.volume} Audio Settings</button>
          <button class="btn btn-sm" id="btn-open-studio-modal">${ICONS.mic} Dialogue Studio</button>
          <button class="btn btn-danger btn-sm" id="btn-quit-match">Return to Menu</button>
        </div>
      </div>
    `;
  }

  private renderAudioModal(): string {
    const s = this.engine.audio.settings;
    const sliders: [keyof typeof s, string][] = [
      ['master', 'Master Volume'],
      ['voices', 'Meme Voice Lines'],
      ['combat', 'Combat Effects'],
      ['vehicle', 'Scooter Engine'],
      ['music', 'Street Groove Music'],
      ['ambience', 'Bazaar Ambience'],
      ['ui', 'UI Cues'],
    ];
    return `
      <div class="overlay-screen overlay-backdrop">
        <div class="panel modal-card panel-gold" style="max-width:600px;">
          <div class="modal-header">
            <h2 class="modal-title">Audio Settings</h2>
            <button class="btn btn-sm" id="btn-close-modal">${ICONS.close} Close</button>
          </div>
          ${sliders
            .map(([key, label]) => {
              const val = Math.round(Number(s[key]) * 100);
              return `
              <div class="slider-row">
                <span>${label}</span>
                <input type="range" min="0" max="100" value="${val}" data-audio-bus="${key}" />
                <span class="mono" data-audio-val="${key}">${val}%</span>
              </div>
            `;
            })
            .join('')}
          <div class="grid-2" style="padding-top:8px;">
            <button class="btn btn-sm ${!s.unfilteredMode ? 'btn-green' : ''}" id="btn-mode-clean">Clean Mode</button>
            <button class="btn btn-sm ${s.unfilteredMode ? 'btn-danger' : ''}" id="btn-mode-unfiltered">Unfiltered Banter</button>
          </div>
          <div class="grid-2">
            <button class="btn btn-sm" id="btn-toggle-mute-voices">${s.muteVoices ? 'Voices Muted' : 'Voices Active'}</button>
            <button class="btn btn-sm" id="btn-toggle-captions">${s.captionsEnabled ? 'Captions On' : 'Captions Off'}</button>
          </div>
          <div class="menu-row">
            <button class="btn btn-sm" id="btn-test-voice">${ICONS.volume} Test Meme Line</button>
            <button class="btn btn-sm" id="btn-open-studio-from-audio">${ICONS.mic} Open Dialogue Studio</button>
          </div>
          <button class="btn btn-xs" id="btn-reset-audio">Reset Audio Defaults</button>
        </div>
      </div>
    `;
  }

  private renderStudioModal(): string {
    const clips = this.engine.audio.customClips;
    return `
      <div class="overlay-screen overlay-backdrop">
        <div class="panel modal-card modal-wide panel-gold">
          <div class="modal-header">
            <h2 class="modal-title">Dialogue Studio</h2>
            <button class="btn btn-sm" id="btn-close-modal">${ICONS.close} Close</button>
          </div>
          <div class="info-inline">Upload your own authorized WAV or MP3 meme clips (max 6.0 s, max 5 MB). Saved strictly in local browser IndexedDB. Bundled defaults use verified CC0 / Public Domain studio recordings (no synthetic TTS). Copyrighted Bollywood / TV audio is intentionally excluded so players can import authorized clips locally.</div>
          ${
            this.studioMessage
              ? `<div class="${this.studioMessage.kind === 'error' ? 'error-inline' : 'info-inline'}">${this.escapeHtml(this.studioMessage.text)}</div>`
              : ''
          }
          <div class="grid-2" style="align-items:end;">
            <label class="field-label">
              Assign Upload to Gameplay Event
              <select class="select" id="studio-event-select">
                ${AUDIO_EVENT_LIST.map((ev) => `<option value="${ev.event}" ${this.studioEvent === ev.event ? 'selected' : ''}>${ev.label}</option>`).join('')}
              </select>
            </label>
            <label class="btn btn-primary" style="cursor:pointer;">
              ${ICONS.upload} Upload WAV or MP3
              <input type="file" id="studio-file-input" accept=".wav,.mp3,audio/wav,audio/mpeg" style="display:none;" />
            </label>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;max-height:280px;overflow-y:auto;">
            ${
              clips.length === 0
                ? `<div class="choice-desc" style="padding:16px;text-align:center;border:2px dashed var(--border);border-radius:10px;">No custom recordings yet. Upload a clip above or preview the built in Hindi and Hinglish pack below.</div>`
                : clips
                    .map(
                      (c) => `
                <div class="clip-row">
                  <input class="input" style="flex:1;min-width:140px;" value="${this.escapeHtml(c.name)}" data-rename-id="${c.id}" />
                  <select class="select" data-reassign-id="${c.id}">
                    ${AUDIO_EVENT_LIST.map((ev) => `<option value="${ev.event}" ${c.event === ev.event ? 'selected' : ''}>${ev.label}</option>`).join('')}
                  </select>
                  <span class="mono" style="font-size:12px;color:var(--muted);">${c.durationSec.toFixed(1)}s</span>
                  <button class="btn btn-xs" data-preview-custom="${c.id}">${ICONS.play}</button>
                  <button class="btn btn-xs ${c.enabled ? 'btn-green' : ''}" data-toggle-custom="${c.id}">${c.enabled ? 'ON' : 'OFF'}</button>
                  <button class="btn btn-xs btn-danger" data-delete-custom="${c.id}">${ICONS.trash}</button>
                </div>
              `
                    )
                    .join('')
            }
          </div>

          <div style="border-top:1px solid var(--border);padding-top:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <button class="btn btn-sm" id="btn-preview-default-event">${ICONS.volume} Preview Built in Line for Event</button>
            <button class="btn btn-xs btn-danger" id="btn-studio-restore">Restore Default Dialogue</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderResults(): string {
    const modeDef = GAME_MODES[this.resultsMode] ?? GAME_MODES.parcel_wars;
    const isHost = !this.engine.network.room || this.lobbyState?.hostSessionId === this.engine.network.sessionId;
    return `
      <div class="overlay-screen overlay-backdrop">
        <div class="panel modal-card panel-gold modal-wide">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">${ICONS.trophy} Match Results</h2>
              <div class="choice-desc">${this.escapeHtml(modeDef.name)} · Masala Chowk</div>
            </div>
            <div class="mono" style="font-size:20px;color:var(--marigold);font-weight:700;">Winner: ${this.escapeHtml(this.resultsRows[0]?.name ?? 'Draw')}</div>
          </div>
          <table class="table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Rider</th>
                <th>Score</th>
                <th>Deliveries</th>
                <th>Steals</th>
                <th>KOs</th>
                <th>Streak</th>
              </tr>
            </thead>
            <tbody>
              ${this.resultsRows
                .map(
                  (r) => `
                <tr style="${r.rank === 1 ? 'color:var(--marigold);font-weight:600;' : ''}">
                  <td class="mono">#${r.rank}</td>
                  <td>${this.escapeHtml(r.name)} ${r.isBot ? '<span style="font-size:11px;color:var(--muted);">(AI)</span>' : ''}</td>
                  <td class="mono">${r.score}</td>
                  <td class="mono">${r.deliveries}</td>
                  <td class="mono">${r.steals}</td>
                  <td class="mono">${r.kos}</td>
                  <td class="mono">${r.bestStreak}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
          <div class="menu-row">
            ${
              isHost
                ? `<button class="btn btn-primary" id="btn-rematch">${ICONS.play} Play Again</button>`
                : `<button class="btn btn-sm" disabled>Waiting for Host Rematch</button>`
            }
            <button class="btn btn-sm" id="btn-results-menu">Return to Menu</button>
          </div>
        </div>
      </div>
    `;
  }

  private bindEvents() {
    const q = (id: string) => this.root.querySelector(id);

    // Main menu
    q('#btn-play-solo')?.addEventListener('click', () => {
      this.clickSfx();
      this.noticeText = '';
      this.screen = 'hud';
      this.render();
      this.engine.startSoloMatch(this.selectedMode, this.aiCount);
    });
    q('#btn-open-modes')?.addEventListener('click', () => {
      this.clickSfx();
      this.screen = 'modes';
      this.render();
    });
    q('#btn-open-garage')?.addEventListener('click', () => {
      this.clickSfx();
      this.screen = 'garage';
      this.render();
    });
    q('#btn-open-mp')?.addEventListener('click', () => {
      this.clickSfx();
      this.lobbyError = '';
      this.screen = 'lobby';
      this.render();
    });
    q('#btn-open-audio')?.addEventListener('click', () => {
      this.clickSfx();
      this.modal = 'audio';
      this.render();
    });
    q('#btn-open-studio')?.addEventListener('click', () => {
      this.clickSfx();
      void this.engine.audio.ensureUnlocked().then(() => {
        this.modal = 'studio';
        this.render();
      });
    });

    q('#btn-back-menu')?.addEventListener('click', () => {
      this.clickSfx();
      this.screen = 'menu';
      this.render();
      void this.checkHealth();
    });

    // Mode selector
    this.root.querySelectorAll('[data-mode]').forEach((el) => {
      el.addEventListener('click', () => {
        this.clickSfx();
        this.selectedMode = (el as HTMLElement).dataset.mode as GameModeId;
        this.render();
      });
    });
    const aiInput = q('#input-ai-count') as HTMLInputElement | null;
    aiInput?.addEventListener('input', () => {
      this.aiCount = Number(aiInput.value);
      const val = q('#ai-count-val');
      if (val) val.textContent = String(this.aiCount);
    });
    q('#select-env-preset')?.addEventListener('change', (e) => {
      this.engine.setEnvironment((e.target as HTMLSelectElement).value as EnvironmentPreset);
    });
    q('#select-traffic-density')?.addEventListener('change', (e) => {
      this.engine.setTrafficDensity((e.target as HTMLSelectElement).value as TrafficDensity);
    });
    q('#btn-start-solo-mode')?.addEventListener('click', () => {
      this.clickSfx();
      this.screen = 'hud';
      this.render();
      this.engine.startSoloMatch(this.selectedMode, this.aiCount);
    });
    q('#btn-create-from-modes')?.addEventListener('click', () => {
      this.clickSfx();
      this.screen = 'lobby';
      this.render();
    });

    // Garage
    const nameInput = q('#input-player-name') as HTMLInputElement | null;
    nameInput?.addEventListener('input', () => {
      this.profile.name = nameInput.value.slice(0, 18) || 'Gully Rider';
      this.saveProfile();
    });
    this.root.querySelectorAll('[data-char]').forEach((el) => {
      el.addEventListener('click', () => {
        this.clickSfx();
        const id = (el as HTMLElement).dataset.char as CharacterId;
        this.profile.characterId = id;
        this.profile.helmetId = CHARACTERS[id].helmetDefault;
        this.saveProfile();
        this.render();
      });
    });
    this.root.querySelectorAll('[data-scooter]').forEach((el) => {
      el.addEventListener('click', () => {
        this.clickSfx();
        const id = (el as HTMLElement).dataset.scooter as ScooterId;
        this.profile.scooterId = id;
        this.profile.paintHex = SCOOTERS[id].defaultColor;
        this.saveProfile();
        this.render();
      });
    });
    this.root.querySelectorAll('[data-paint]').forEach((el) => {
      el.addEventListener('click', () => {
        this.clickSfx();
        this.profile.paintHex = (el as HTMLElement).dataset.paint!;
        this.saveProfile();
        this.render();
      });
    });
    q('#select-helmet')?.addEventListener('change', (e) => {
      this.profile.helmetId = (e.target as HTMLSelectElement).value as HelmetId;
      this.saveProfile();
    });
    q('#select-cosmetic')?.addEventListener('change', (e) => {
      this.profile.cosmeticId = (e.target as HTMLSelectElement).value as CosmeticId;
      this.saveProfile();
    });
    q('#btn-preview-char-voice')?.addEventListener('click', () => {
      void this.engine.audio.ensureUnlocked().then(() => {
        void this.engine.audio.playVoiceEvent('horn_taunt', {
          speaker: CHARACTERS[this.profile.characterId].name,
          pitchMul: CHARACTERS[this.profile.characterId].voicePitch,
        });
      });
    });
    q('#btn-garage-play')?.addEventListener('click', () => {
      this.clickSfx();
      this.screen = 'hud';
      this.render();
      this.engine.startSoloMatch(this.selectedMode, this.aiCount);
    });

    // Multiplayer Lobby
    q('#btn-create-room')?.addEventListener('click', async () => {
      this.clickSfx();
      this.lobbyError = '';
      const modeSel = (q('#mp-mode-select') as HTMLSelectElement | null)?.value as GameModeId | undefined;
      const aiSel = Number((q('#mp-ai-select') as HTMLSelectElement | null)?.value ?? 3);
      if (modeSel) this.selectedMode = modeSel;
      this.aiCount = aiSel;
      try {
        const code = await this.engine.createMultiplayerRoom(this.selectedMode, this.aiCount);
        this.lobbyRoomCode = code;
        this.render();
      } catch (err) {
        this.lobbyError = err instanceof Error ? err.message : 'Unable to reach multiplayer server.';
        this.render();
      }
    });

    q('#btn-join-room')?.addEventListener('click', async () => {
      this.clickSfx();
      const raw = (q('#input-room-code') as HTMLInputElement | null)?.value ?? '';
      const code = sanitizeRoomCode(raw);
      if (!code) {
        this.lobbyError = 'Enter a 5 character room code.';
        this.render();
        return;
      }
      const check = await this.engine.network.checkRoomCode(code);
      if (!check.exists) {
        this.lobbyError = check.error ?? `Room ${code} was not found.`;
        this.render();
        return;
      }
      try {
        await this.engine.joinMultiplayerRoom(code);
        this.lobbyRoomCode = code;
        this.lobbyError = '';
        this.render();
      } catch (err) {
        this.lobbyError = err instanceof Error ? err.message : 'Could not join room.';
        this.render();
      }
    });

    q('#btn-leave-room')?.addEventListener('click', () => {
      this.clickSfx();
      this.lobbyState = null;
      this.engine.returnToMenu();
      this.screen = 'menu';
      this.render();
    });

    q('#btn-copy-code')?.addEventListener('click', () => {
      if (this.lobbyRoomCode) {
        void navigator.clipboard?.writeText(this.lobbyRoomCode);
        const btn = q('#btn-copy-code');
        if (btn) btn.textContent = 'Copied';
      }
    });

    q('#lobby-mode-select')?.addEventListener('change', (e) => {
      const m = (e.target as HTMLSelectElement).value as GameModeId;
      this.selectedMode = m;
      this.engine.network.sendAction({ type: 'select_mode', mode: m, aiCount: this.aiCount });
    });
    q('#lobby-ai-select')?.addEventListener('change', (e) => {
      const n = Number((e.target as HTMLSelectElement).value);
      this.aiCount = n;
      this.engine.network.sendAction({ type: 'select_mode', mode: this.selectedMode, aiCount: n });
    });
    q('#btn-host-start')?.addEventListener('click', () => {
      this.clickSfx();
      this.screen = 'hud';
      this.render();
      this.engine.network.sendAction({ type: 'start_match', mode: this.selectedMode, aiCount: this.aiCount });
    });

    // HUD buttons & Touch controls
    q('#btn-hud-audio')?.addEventListener('click', () => {
      this.modal = 'audio';
      this.render();
    });
    q('#btn-hud-pause')?.addEventListener('click', () => {
      this.engine.togglePause();
    });
    this.bindTouchControls();

    // Pause Modal
    q('#btn-resume')?.addEventListener('click', () => this.engine.togglePause());
    q('#pause-env-select')?.addEventListener('change', (e) => {
      this.engine.setEnvironment((e.target as HTMLSelectElement).value as EnvironmentPreset);
    });
    q('#pause-traffic-select')?.addEventListener('change', (e) => {
      this.engine.setTrafficDensity((e.target as HTMLSelectElement).value as TrafficDensity);
    });
    q('#btn-open-audio-modal')?.addEventListener('click', () => {
      this.modal = 'audio';
      this.render();
    });
    q('#btn-open-studio-modal')?.addEventListener('click', () => {
      this.modal = 'studio';
      this.render();
    });
    q('#btn-quit-match')?.addEventListener('click', () => {
      this.engine.returnToMenu();
      this.modal = 'none';
      this.screen = 'menu';
      this.render();
    });

    // Audio Modal
    q('#btn-close-modal')?.addEventListener('click', () => {
      this.clickSfx();
      this.modal = 'none';
      this.render();
    });
    this.root.querySelectorAll('[data-audio-bus]').forEach((el) => {
      el.addEventListener('input', () => {
        const key = (el as HTMLInputElement).dataset.audioBus as keyof typeof this.engine.audio.settings;
        const pct = Number((el as HTMLInputElement).value);
        (this.engine.audio.settings as any)[key] = pct / 100;
        this.engine.audio.saveSettings();
        const out = this.root.querySelector(`[data-audio-val="${key}"]`);
        if (out) out.textContent = `${pct}%`;
      });
    });
    q('#btn-mode-clean')?.addEventListener('click', () => {
      this.engine.audio.settings.unfilteredMode = false;
      this.engine.audio.saveSettings();
      this.render();
    });
    q('#btn-mode-unfiltered')?.addEventListener('click', () => {
      this.engine.audio.settings.unfilteredMode = true;
      this.engine.audio.saveSettings();
      this.render();
    });
    q('#btn-toggle-mute-voices')?.addEventListener('click', () => {
      this.engine.audio.settings.muteVoices = !this.engine.audio.settings.muteVoices;
      this.engine.audio.saveSettings();
      this.render();
    });
    q('#btn-toggle-captions')?.addEventListener('click', () => {
      this.engine.audio.settings.captionsEnabled = !this.engine.audio.settings.captionsEnabled;
      this.engine.audio.saveSettings();
      this.render();
    });
    q('#btn-test-voice')?.addEventListener('click', () => {
      void this.engine.audio.ensureUnlocked().then(() => {
        void this.engine.audio.playVoiceEvent('parcel_steal', { speaker: this.profile.name });
      });
    });
    q('#btn-open-studio-from-audio')?.addEventListener('click', () => {
      this.modal = 'studio';
      this.render();
    });
    q('#btn-reset-audio')?.addEventListener('click', () => {
      this.engine.audio.resetSettings();
      this.render();
    });

    // Dialogue Studio Modal
    q('#studio-event-select')?.addEventListener('change', (e) => {
      this.studioEvent = (e.target as HTMLSelectElement).value as AudioEventId;
    });
    const fileInput = q('#studio-file-input') as HTMLInputElement | null;
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const ctx = await this.engine.audio.ensureUnlocked();
      const res = await this.engine.audio.store.validateAndImportFile(file, this.studioEvent, ctx);
      if (res.ok) {
        await this.engine.audio.loadCustomClips();
        this.studioMessage = { kind: 'info', text: `Saved "${res.record.name}" (${res.record.durationSec}s) locally in IndexedDB.` };
      } else {
        this.studioMessage = { kind: 'error', text: res.error };
      }
      this.render();
    });
    this.root.querySelectorAll('[data-rename-id]').forEach((el) => {
      el.addEventListener('change', async () => {
        const id = (el as HTMLInputElement).dataset.renameId!;
        const rec = this.engine.audio.customClips.find((c) => c.id === id);
        if (!rec) return;
        rec.name = (el as HTMLInputElement).value.trim().slice(0, 32) || rec.name;
        await this.engine.audio.store.save(rec);
      });
    });
    this.root.querySelectorAll('[data-reassign-id]').forEach((el) => {
      el.addEventListener('change', async () => {
        const id = (el as HTMLSelectElement).dataset.reassignId!;
        const rec = this.engine.audio.customClips.find((c) => c.id === id);
        if (!rec) return;
        rec.event = (el as HTMLSelectElement).value as AudioEventId;
        await this.engine.audio.store.save(rec);
      });
    });
    this.root.querySelectorAll('[data-preview-custom]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = (el as HTMLElement).dataset.previewCustom!;
        const rec = this.engine.audio.customClips.find((c) => c.id === id);
        if (rec) void this.engine.audio.previewArrayBuffer(rec.audioData);
      });
    });
    this.root.querySelectorAll('[data-toggle-custom]').forEach((el) => {
      el.addEventListener('click', async () => {
        const id = (el as HTMLElement).dataset.toggleCustom!;
        const rec = this.engine.audio.customClips.find((c) => c.id === id);
        if (!rec) return;
        rec.enabled = !rec.enabled;
        await this.engine.audio.store.save(rec);
        this.render();
      });
    });
    this.root.querySelectorAll('[data-delete-custom]').forEach((el) => {
      el.addEventListener('click', async () => {
        const id = (el as HTMLElement).dataset.deleteCustom!;
        await this.engine.audio.store.remove(id);
        await this.engine.audio.loadCustomClips();
        this.studioMessage = { kind: 'info', text: 'Custom clip removed from local storage.' };
        this.render();
      });
    });
    q('#btn-preview-default-event')?.addEventListener('click', () => {
      const clips = this.engine.audio.getDefaultClipsForEvent(this.studioEvent);
      if (clips[0]) void this.engine.audio.previewClipUrl(clips[0].file);
    });
    q('#btn-studio-restore')?.addEventListener('click', async () => {
      await this.engine.audio.store.clearAll();
      await this.engine.audio.loadCustomClips();
      this.engine.audio.resetSettings();
      this.studioMessage = { kind: 'info', text: 'Restored default dialogue settings.' };
      this.render();
    });

    // Results
    q('#btn-rematch')?.addEventListener('click', () => {
      this.clickSfx();
      if (this.engine.network.room) {
        this.screen = 'hud';
        this.render();
        this.engine.network.sendAction({ type: 'rematch' });
      } else {
        this.screen = 'hud';
        this.render();
        this.engine.startSoloMatch(this.selectedMode, this.aiCount);
      }
    });
    q('#btn-results-menu')?.addEventListener('click', () => {
      this.clickSfx();
      this.engine.returnToMenu();
      this.screen = 'menu';
      this.render();
    });
  }

  private bindTouchControls() {
    const joy = this.root.querySelector('#touch-joystick') as HTMLElement | null;
    const knob = this.root.querySelector('#touch-knob') as HTMLElement | null;
    if (joy && knob) {
      let activeId: number | null = null;
      const updateJoy = (clientX: number, clientY: number) => {
        const rect = joy.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const maxR = rect.width * 0.36;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const d = Math.hypot(dx, dy);
        if (d > maxR) {
          dx = (dx / d) * maxR;
          dy = (dy / d) * maxR;
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.engine.input.setTouchAxis(-(dx / maxR), -(dy / maxR));
      };
      joy.addEventListener('pointerdown', (e) => {
        activeId = e.pointerId;
        joy.setPointerCapture(e.pointerId);
        updateJoy(e.clientX, e.clientY);
      });
      joy.addEventListener('pointermove', (e) => {
        if (e.pointerId === activeId) updateJoy(e.clientX, e.clientY);
      });
      const reset = () => {
        activeId = null;
        knob.style.transform = 'translate(0,0)';
        this.engine.input.setTouchAxis(0, 0);
      };
      joy.addEventListener('pointerup', reset);
      joy.addEventListener('pointercancel', reset);
    }

    const bindHold = (sel: string, cb: (down: boolean) => void) => {
      const btn = this.root.querySelector(sel);
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        cb(true);
      });
      btn.addEventListener('pointerup', () => cb(false));
      btn.addEventListener('pointercancel', () => cb(false));
    };
    this.root.querySelector('#touch-punch')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.triggerLocalPunch();
    });
    this.root.querySelector('#touch-item')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.triggerLocalPowerUp();
    });
    bindHold('#touch-drift', (d) => this.engine.input.setTouchDrift(d));
    bindHold('#touch-boost', (d) => this.engine.input.setTouchBoost(d));
  }

  private updateHud(snap: HudSnapshot) {
    this.lastHudSnap = snap;
    if (this.screen !== 'hud') return;
    const q = (id: string) => this.root.querySelector(id) as HTMLElement | null;

    const modeLabel = q('#hud-mode-label');
    if (modeLabel) modeLabel.textContent = (GAME_MODES[snap.mode]?.name ?? snap.mode).toUpperCase();
    const timer = q('#hud-timer');
    if (timer) timer.textContent = this.formatTime(snap.timeRemaining);
    const roomPill = q('#hud-room-pill');
    if (roomPill) {
      roomPill.style.display = snap.isMultiplayer && snap.roomCode ? 'inline' : 'none';
      roomPill.textContent = snap.roomCode ? `ROOM ${snap.roomCode}` : '';
    }

    const ann = q('#hud-announcement');
    if (ann) {
      ann.style.display = snap.announcement ? 'block' : 'none';
      ann.textContent = snap.announcement;
    }

    const cdWrap = q('#hud-countdown');
    const cdText = q('#hud-countdown-text');
    if (cdWrap && cdText) {
      cdWrap.style.display = snap.countdownText ? 'flex' : 'none';
      cdText.textContent = snap.countdownText;
    }

    const speed = q('#hud-speed');
    if (speed) speed.textContent = String(snap.speedKmh);
    const surf = q('#hud-surface');
    if (surf) surf.textContent = `KM/H · ${snap.surface.replace('_', ' ').toUpperCase()}`;
    const perf = q('#hud-perf');
    if (perf) {
      perf.style.display = this.engine.showPerf ? 'block' : 'none';
      perf.textContent = `${snap.fps} FPS · ${snap.drawCalls} DRAW`;
    }
    const hpFill = q('#hud-hp-fill');
    if (hpFill) {
      const pct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
      hpFill.style.width = `${pct}%`;
      hpFill.style.background = pct > 55 ? '#22c55e' : pct > 25 ? '#facc15' : '#ef4444';
    }
    const boostFill = q('#hud-boost-fill');
    if (boostFill) boostFill.style.width = `${Math.round(snap.boostCharge * 100)}%`;

    const parcelPill = q('#hud-parcel-pill');
    if (parcelPill) {
      parcelPill.style.display = snap.hasParcelId ? 'flex' : 'none';
      if (snap.hasParcelId) {
        const pn = q('#hud-parcel-name');
        const pd = q('#hud-parcel-dist');
        const arr = q('#hud-parcel-arrow');
        if (pn) pn.textContent = snap.parcelLabel;
        if (pd) pd.textContent = `${snap.targetZoneLabel} · ${snap.targetZoneDistM}m`;
        if (arr) arr.style.transform = `rotate(${-snap.targetZoneDirRad}rad)`;
      }
    }

    const puSlot = q('#hud-powerup-slot');
    const puName = q('#hud-powerup-name');
    const puHint = q('#hud-powerup-hint');
    if (puSlot && puName && puHint) {
      if (snap.powerUp) {
        const def = POWER_UPS[snap.powerUp];
        puSlot.classList.add('ready');
        puName.textContent = def.name;
        puName.style.color = def.colorHex;
        puHint.textContent = 'Press E to activate';
      } else {
        puSlot.classList.remove('ready');
        puName.textContent = snap.hasShield ? 'Brass Kavach Active' : 'No Power Up';
        puName.style.color = '#fef3c7';
        puHint.textContent = 'Drive over glowing nodes';
      }
    }

    const lb = q('#hud-leaderboard');
    if (lb) {
      lb.innerHTML = snap.leaderboard
        .map(
          (p, i) => `
          <div class="lb-row ${p.isLocal ? 'local' : ''}">
            <span style="display:flex;align-items:center;gap:6px;">${i + 1}. ${this.escapeHtml(p.name.slice(0, 12))} ${p.hasParcel ? '<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#facc15;" title="Carrying parcel"></span>' : ''}</span>
            <span class="mono">${p.score}</span>
          </div>
        `
        )
        .join('');
    }

    this.drawMinimap(snap);
  }

  private drawMinimap(snap: HudSnapshot) {
    const canvas = this.minimapCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const scale = size / 136;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const toMap = (x: number, z: number) => [cx + x * scale, cy + z * scale] as const;

    ctx.fillStyle = '#27272a';
    ctx.fillRect(0, 0, size, size);

    // Draw roads
    ctx.strokeStyle = '#52525b';
    ctx.lineWidth = DISTRICT.roadWidth * scale;
    for (const c of DISTRICT.roadCenters) {
      const [vx] = toMap(c, 0);
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx, size);
      ctx.stroke();

      const [, hz] = toMap(0, c);
      ctx.beginPath();
      ctx.moveTo(0, hz);
      ctx.lineTo(size, hz);
      ctx.stroke();
    }
    // Roundabout
    ctx.beginPath();
    ctx.arc(cx, cy, 14 * scale, 0, Math.PI * 2);
    ctx.lineWidth = 10 * scale;
    ctx.stroke();

    // Shortcut alleys (all 4 quadrants)
    ctx.strokeStyle = '#71717a';
    ctx.lineWidth = 5 * scale;
    const alleySegs: [number, number, number, number][] = [
      [-26, -52, -26, -26], [-52, -26, -26, -26],
      [26, -52, 26, -26], [52, -26, 26, -26],
      [-26, 52, -26, 26], [-52, 26, -26, 26],
      [26, 52, 26, 26], [52, 26, 26, 26],
    ];
    for (const [ax1, az1, ax2, az2] of alleySegs) {
      const [x1, y1] = toMap(ax1, az1);
      const [x2, y2] = toMap(ax2, az2);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // Safe zone in survival run
    if (GAME_MODES[snap.mode]?.shrinkHazard) {
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, snap.safeZoneRadius * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Delivery zones
    for (const z of snap.zones) {
      const [mx, my] = toMap(z.x, z.z);
      ctx.fillStyle = z.color;
      ctx.beginPath();
      ctx.arc(mx, my, z.active ? 6 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Unheld parcels
    for (const p of snap.parcels) {
      if (p.held) continue;
      const [mx, my] = toMap(p.x, p.z);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(mx - 2.5, my - 2.5, 5, 5);
    }

    // Traffic
    ctx.fillStyle = '#9ca3af';
    for (const t of snap.traffic) {
      const [mx, my] = toMap(t.x, t.z);
      ctx.fillRect(mx - 2, my - 2, 4, 4);
    }

    // Players
    for (const p of snap.leaderboard) {
      if (p.eliminated) continue;
      const [mx, my] = toMap(p.x, p.z);
      ctx.fillStyle = p.isLocal ? '#fde047' : p.color;
      ctx.beginPath();
      ctx.arc(mx, my, p.isLocal ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (p.isLocal) {
        ctx.strokeStyle = '#181818';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }
}
