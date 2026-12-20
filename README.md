# SEM Studio

포트폴리오의 진입점은 `index.html`입니다. 홈과 캐러셀은 WebGPU에서 렌더링하고, 지원하지 않는 브라우저에서는 대체 화면을 표시합니다.

```sh
node --test tests/*.test.cjs
node scripts/build-static.mjs
```

Cloudflare Pages에 GitHub 저장소를 연결한 뒤 프로덕션 브랜치는 `main`, 빌드 명령은 `node scripts/build-static.mjs`, 빌드 출력 디렉터리는 `dist`로 설정합니다. Pages 프로젝트 이름은 `wrangler.jsonc`와 일치해야 합니다. 렌더러를 바꿀 때는 `AGENTS.md`의 WASI 빌드 절차에 따라 번들까지 같이 갱신합니다.
