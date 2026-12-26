import './styles/main.css';
import { GameEngine } from './core/GameEngine';
import { logger } from './core/Logger';
import { UIManager } from './ui/UIManager';

async function bootstrap() {
  const canvas = document.querySelector('#game-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.querySelector('#ui-root') as HTMLElement | null;
  if (!canvas || !uiRoot) {
    throw new Error('Missing #game-canvas or #ui-root mount elements.');
  }

  let engineRef: GameEngine | null = null;
  const tempProfile = (() => {
    try {
      const raw = localStorage.getItem('gully_rush_profile_v1');
      if (raw) return JSON.parse(raw);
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
  })();

  engineRef = new GameEngine(canvas, tempProfile);
  new UIManager(uiRoot, engineRef);
  await engineRef.init();
}

bootstrap().catch((err) => {
  logger.error('Bootstrap', 'Fatal initialization error', err);
});
