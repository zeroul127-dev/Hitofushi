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
  message: '',      // 재생할 수 없을 때 보여줄 말
  onChange() {},    // 상태가 바뀌면 화면 쪽에서 버튼을 고친다

  // 공부할 소절을 정한다. 재생은 시작하지 않는다.
  open(videoId, line) {
    if (this.line !== line || this.videoId !== videoId) {
      this.stop();
      this.fresh = true;
    }
    this.line = line;
    if (this.videoId === videoId) return;
    this.videoId = videoId;
    this.message = videoId ? '' : '곡 파일에 유튜브 주소가 없어요.';
    if (!videoId) return;
    if (this.ready) this.yt.cueVideoById(videoId);
    else this.load();
  },
  play() {
    if (!this.ready || !this.canPlay()) return;
    // 곡 전체를 듣다가 멈췄으면 그 자리부터 이어서 듣는다
    if (this.line !== WHOLE_SONG || this.fresh) this.yt.seekTo(this.line.start, true);
    this.fresh = false;
    this.yt.playVideo();
  },
  stop() {
    if (this.ready) this.yt.pauseVideo();
  },
  canPlay() {
    return this.ready && !this.message && !!this.line && this.line.start !== null && this.line.end > this.line.start;
  },

  load() {
    if (document.querySelector('#yt-api')) return;
    window.onYouTubeIframeAPIReady = () => {
      this.yt = new YT.Player('yt', {
        videoId: this.videoId,
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0 },
        events: {
          onReady: () => {
            this.ready = true;
            if (this.yt.getVideoData().video_id !== this.videoId) this.yt.cueVideoById(this.videoId);
            this.onChange();
          },
          onStateChange: e => this.changed(e.data),
          onError: e => {
            this.message = [101, 150].includes(e.data) ? '앱 안에서 재생이 막힌 곡이에요.' : `유튜브에서 재생하지 못했어요. (오류 ${e.data})`;
            this.onChange();
          },
        },
      });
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
  changed(state) {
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
