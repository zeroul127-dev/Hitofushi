'use strict';
/* 유튜브 플레이어. 정해진 소절의 시작부터 끝까지만, 또는 곡 전체를 재생한다. */
const WHOLE_SONG = { start: 0, end: Infinity };
const player = {
  yt: null,         // 유튜브가 만들어 주는 플레이어
  ready: false,
  videoId: '',
  line: null,       // 지금 소절 { start, end } 또는 WHOLE_SONG
  fresh: true,      // 아직 한 번도 재생하지 않았다
  playing: false,
  warmed: '',       // 첫 부분을 미리 받은 영상
  warming: 0,       // 미리 받는 중이면 제한 시간 타이머
  message: '',      // 재생할 수 없을 때 보여줄 말
  onChange() {},    // 상태가 바뀌면 화면 쪽에서 버튼을 고친다

  // 공부할 소절을 정한다. 재생은 시작하지 않는다.
  open(videoId, line) {
    if (this.line !== line || this.videoId !== videoId) {
      if (!this.warming) this.stop();
      this.fresh = true;
    }
    this.line = line;
    if (this.videoId !== videoId) this.setVideo(videoId);
    this.warm();
  },
  // 앱을 켤 때 유튜브 플레이어를 미리 불러온다
  preload(videoId) {
    if (videoId && !this.videoId) this.setVideo(videoId);
  },
  setVideo(videoId) {
    this.videoId = videoId;
    this.message = videoId ? '' : '곡 파일에 유튜브 주소가 없어요.';
    if (!videoId) return;
    if (this.ready) this.yt.cueVideoById(videoId);
    else this.load();
  },
  // 재생 버튼을 누르기 전에 소리 없이 잠깐 재생했다 멈춰서 영상의 첫 부분을 받아 둔다
  warm() {
    if (!this.ready || this.message || this.warmed === this.videoId || document.querySelector('#video').hidden) return;
    this.warmed = this.videoId;
    clearTimeout(this.warming);
    this.warming = setTimeout(() => { this.stop(); this.endWarm(); }, 10000);
    this.yt.mute();
    if (this.line.start) this.yt.seekTo(this.line.start, true);
    this.yt.playVideo();
  },
  endWarm() {
    clearTimeout(this.warming);
    this.warming = 0;
    this.yt.unMute();
  },
  play() {
    if (!this.canPlay()) return;
    if (this.warming) this.endWarm();
    // 곡 전체를 듣다가 멈췄으면 그 자리부터 이어서 듣는다
    if (this.line !== WHOLE_SONG || this.fresh) this.yt.seekTo(this.line.start, true);
    this.fresh = false;
    this.yt.playVideo();
  },
  // 소절 목록에서 고른 소절부터 곡 끝까지 이어서 듣는다
  playFrom(time) {
    if (this.line !== WHOLE_SONG || !this.canPlay()) return;
    if (this.warming) this.endWarm();
    this.fresh = false;
    this.yt.seekTo(time, true);
    this.yt.playVideo();
  },
  // 시간 찍기에서 찍은 구간 하나를 들어본다. 끝에서 멈춘다.
  hear(start, end) {
    if (!this.ready || this.message) return;
    if (this.warming) this.endWarm();
    this.line = { start, end };
    this.fresh = false;
    this.setRate(1);
    this.yt.seekTo(start, true);
    this.yt.playVideo();
    this.onChange();
  },
  stop() {
    if (this.ready) this.yt.pauseVideo();
  },
  // 시간 찍기에서 쓴다
  now() {
    return this.ready ? this.yt.getCurrentTime() : 0;
  },
  seek(time) {
    if (!this.ready) return;
    if (this.warming) this.endWarm();
    this.fresh = false;
    this.yt.seekTo(Math.max(0, time), true);
  },
  setRate(rate) {
    if (this.ready && this.yt.getPlaybackRate() !== rate) this.yt.setPlaybackRate(rate);
  },
  canPlay() {
    return this.ready && !this.message && !!this.line && this.line.start !== null && this.line.end > this.line.start;
  },

  // 곡 목록으로 돌아갈 때 영상을 통째로 없앤다.
  // 폰의 Chrome은 숨긴 영상이 있던 자리의 터치를 계속 영상 쪽으로 보내서, 그 자리의 곡이 눌리지 않는다.
  unload() {
    if (!this.yt) return;
    clearTimeout(this.warming);
    this.warming = 0;
    this.yt.destroy();
    document.querySelector('#video').innerHTML = '<div id="yt"></div>';
    Object.assign(this, { yt: null, ready: false, videoId: '', line: null, fresh: true, playing: false, warmed: '', message: '' });
  },

  load() {
    if (window.YT && YT.Player) return this.create();
    if (document.querySelector('#yt-api')) return;
    window.onYouTubeIframeAPIReady = () => {
      this.create();
      setInterval(() => this.watch(), 50);
    };
    const s = document.createElement('script');
    s.id = 'yt-api';
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => {
      s.remove();
      this.videoId = ''; // 소절을 다시 열면 한 번 더 시도한다
      this.message = '유튜브에 연결하지 못했어요. 인터넷을 확인해 주세요.';
      this.onChange();
    };
    document.head.append(s);
  },
  create() {
    if (this.yt) return;
    const yt = this.yt = new YT.Player('yt', {
      videoId: this.videoId,
      width: '100%',
      height: '100%',
      playerVars: { playsinline: 1, rel: 0 },
      events: {
        onReady: () => {
          if (this.yt !== yt) return; // 그새 없앤 영상
          this.ready = true;
          if (yt.getVideoData().video_id !== this.videoId) yt.cueVideoById(this.videoId);
          this.warm();
          this.onChange();
        },
        onStateChange: e => { if (this.yt === yt && this.ready) this.changed(e.data); },
        onError: e => {
          if (this.yt !== yt) return;
          this.message = [101, 150].includes(e.data) ? '앱 안에서 재생이 막힌 곡이에요.' : `유튜브에서 재생하지 못했어요. (오류 ${e.data})`;
          this.onChange();
        },
      },
    });
  },
  changed(state) {
    if (this.warming) {
      if (state === YT.PlayerState.CUED) this.yt.playVideo(); // 영상을 바꾸는 중에 보낸 재생은 무시되므로 다시 보낸다
      if (state === YT.PlayerState.PLAYING) this.yt.pauseVideo();
      if (state === YT.PlayerState.PAUSED) {
        this.endWarm();
        this.yt.seekTo(this.line.start || 0, true);
      }
      return;
    }
    this.playing = state === YT.PlayerState.PLAYING || state === YT.PlayerState.BUFFERING;
    // 영상을 직접 눌러 재생해도 지금 소절에서 시작한다
    if (state === YT.PlayerState.PLAYING && this.canPlay()) {
      const now = this.yt.getCurrentTime();
      if (now < this.line.start - 1 || now >= this.line.end || (this.fresh && now > this.line.start + 1)) this.yt.seekTo(this.line.start, true);
      this.fresh = false;
    }
    this.onChange();
  },
  watch() {
    if (this.ready && this.canPlay() && this.yt.getPlayerState() === YT.PlayerState.PLAYING
      && this.yt.getCurrentTime() >= this.line.end) this.stop();
  },
};
