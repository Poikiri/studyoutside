const audioEngine = new AudioEngine();

const btn = document.getElementById('speaker-btn');
const iconOn = document.getElementById('icon-on');
const iconOff = document.getElementById('icon-off');

function updateIcon(muted) {
  btn.classList.toggle('muted', muted);
  iconOn.style.display = muted ? 'none' : '';
  iconOff.style.display = muted ? '' : 'none';
}

function updatePlayingIndicator(playing) {
  btn.classList.toggle('playing', playing);
}

function applySettingsAudio(settings) {
  audioEngine.setAmbientVolume(settings.ambient.volume);
  audioEngine.setChimeVolume(settings.chime.volume);
  audioEngine.setMuted(settings.ambient.muted);
  updateIcon(settings.ambient.muted);
}

window.overlayApi.getSettings().then(applySettingsAudio);
window.overlayApi.onSettingsChanged(applySettingsAudio);

window.overlayApi.onSetSoundscape(({ id, volume, muted }) => {
  audioEngine.setAmbientVolume(volume);
  audioEngine.setMuted(muted);
  audioEngine.setSoundscape(id);
  updateIcon(muted);
  updatePlayingIndicator(!!id && !muted);
});

window.overlayApi.onPlayChime(({ type, volume }) => {
  audioEngine.setChimeVolume(volume);
  audioEngine.playChime(type);
});

window.overlayApi.onPreviewSoundscape(({ id, seconds }) => {
  audioEngine.previewSoundscape(id, seconds);
});

btn.addEventListener('click', () => {
  audioEngine.resume();
  window.overlayApi.toggleMute();
});

btn.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  window.overlayApi.showContextMenu();
});

btn.addEventListener('dblclick', () => {
  window.overlayApi.openSettings();
});

window.overlayApi.onRequestGeolocation(() => {
  if (!navigator.geolocation) {
    window.overlayApi.reportLocation(null);
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => window.overlayApi.reportLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
    () => window.overlayApi.reportLocation(null),
    { timeout: 5000, maximumAge: 10 * 60 * 1000 }
  );
});
