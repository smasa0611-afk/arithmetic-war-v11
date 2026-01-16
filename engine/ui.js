import { GameState } from '../game/gameState.js';
export const UI = {
    updateGlobalHeader() {
        const u = GameState.user;
        document.getElementById('stat-level').innerText = `RANK ${u.level}`;
        document.getElementById('stat-gold').innerText = u.gold;
        document.getElementById('stat-name').innerText = `ID:${u.id}`;
    }
};