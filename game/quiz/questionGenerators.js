export const QuestionGenerator = {
    generate(grade) {
        const a = Math.floor(Math.random() * 10) + 1;
        const b = Math.floor(Math.random() * 10) + 1;
        return { q: `${a} + ${b} = ?`, ans: a + b, attr: '紅炎魔導' };
    }
};