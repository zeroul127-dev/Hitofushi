'use strict';
/* 비공개 곡 저장소(GitHub)에서 곡 파일을 받아 이 기기에 저장한다. 읽기만 한다. */
const library = {
  // 이 기기에 저장하는 것: 저장소 이름과 토큰, 받아 둔 곡 파일 [{ file, sha, text }]
  get link() { return JSON.parse(localStorage.getItem('hitofushi-link') || 'null'); },
  get files() { return JSON.parse(localStorage.getItem('hitofushi-files') || '[]'); },

  async ask(link, path, accept = 'application/vnd.github+json') {
    let res;
    try {
      res = await fetch(`https://api.github.com/repos/${link.repo}${path}`, {
        cache: 'no-store',
        headers: { Accept: accept, Authorization: `Bearer ${link.token}`, 'X-GitHub-Api-Version': '2022-11-28' },
      });
    } catch { throw new Error('인터넷에 연결하지 못해서 저장된 곡을 보여줘요.'); }
    if (res.ok) return res;
    if (res.status === 401) throw new Error('토큰이 틀렸거나 기간이 끝났어요. 곡 저장소를 다시 연결해 주세요.');
    if (res.status === 404) throw Object.assign(new Error('곡 저장소를 찾지 못했어요. 저장소 이름과 토큰의 권한을 확인해 주세요.'), { status: 404 });
    throw new Error(`GitHub에서 곡을 받지 못했어요. (오류 ${res.status})`);
  },

  async connect(repo, token) {
    const link = { repo, token };
    const info = await (await this.ask(link, '')).json();
    if (!info.private) throw new Error('공개 저장소예요. 가사가 공개되지 않게 비공개(Private)로 바꿔 주세요.');
    await this.download(link); // 파일까지 읽을 수 있을 때만 연결한다
    localStorage.setItem('hitofushi-link', JSON.stringify(link));
  },
  disconnect() {
    localStorage.removeItem('hitofushi-link');
    localStorage.removeItem('hitofushi-files');
  },

  // 새로 올리거나 고친 파일만 받는다. 바뀐 것이 있으면 true
  async download(link = this.link) {
    let list;
    try {
      list = await (await this.ask(link, '/contents/')).json();
    } catch (e) {
      if (e.status !== 404) throw e;
      // 아직 파일이 없는 빈 저장소도 404로 답한다
      const info = await (await this.ask(link, '')).json();
      if (info.size) throw e;
      list = [];
    }
    const old = this.files;
    const now = await Promise.all(list.filter(f => f.type === 'file' && /\.txt$/i.test(f.name)).map(async f =>
      old.find(o => o.file === f.name && o.sha === f.sha)
      || { file: f.name, sha: f.sha, text: await (await this.ask(link, `/git/blobs/${f.sha}`, 'application/vnd.github.raw+json')).text() }));
    const same = now.length === old.length && now.every(f => old.some(o => o.file === f.file && o.sha === f.sha));
    if (!same) localStorage.setItem('hitofushi-files', JSON.stringify(now));
    return !same;
  },
};
