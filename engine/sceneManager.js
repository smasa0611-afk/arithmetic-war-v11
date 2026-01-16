export const SceneManager = {
    show(sceneId) {
        document.querySelectorAll('.scene').forEach(s => s.classList.remove('active'));
        document.getElementById(`scene-${sceneId}`).classList.add('active');
        window.dispatchEvent(new CustomEvent('sceneChange', { detail: sceneId }));
    }
};