# 개인 포트폴리오 개발 지침

- `index.html`이 진입점이고 `styles.css`가 홈과 분야 화면을, `gallery.js`가 해시와 키보드 탐색을 관리한다.
- 홈의 원판, 빛, 파동과 입자는 `renderer/resonance.cpp`의 C++/Wasm 장면과 `renderer/resonance.wgsl`의 WebGPU 셰이더로 그린다. `renderer/renderer.js`는 브라우저 GPU API 연결을 맡는다. 렌더링에 이미지 파일을 사용하지 않는다.
- `index.html`은 브라우저에서 직접 열 수 있다. WebGPU를 지원하는 브라우저에서 애니메이션이 보인다.
- 렌더러 소스 변경 후 루트에서 `WASI_SDK_PATH=/path/to/wasi-sdk renderer/build.sh`로 `resonance.wasm`과 `resonance-data.js`를 함께 갱신한다. WASI SDK 34와 Node.js로 확인했다.
- 루트에서 `node --test tests/*.test.cjs`로 검증한다.
