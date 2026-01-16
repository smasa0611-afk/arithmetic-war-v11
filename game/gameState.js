import { Storage } from '../engine/storage.js';
export const GameState = {
    user: { id: null, grade: 1, level: 1, gold: 0, clearedPrefs: [] },
    init(id, grade) {
        const saved = Storage.load(id);
        if(saved) this.user = saved;
        else { this.user.id = id; this.user.grade = parseInt(grade); }
        this.save();
    },
    save() { Storage.save(this.user.id, this.user); },
    clearPref(id) {
        if(!this.user.clearedPrefs.includes(id)) {
            this.user.clearedPrefs.push(id);
            this.user.gold += 100;
            this.save();
        }
    }
};