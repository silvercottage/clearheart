# Changelog

## v0.3.0-release

> 2026-12-27

## v0.3.0

> 2026-12-27

### Features
- feat(ui): add @staticcanvas/lume tooltips for mmHg and clinical acronyms ([ac0e60d](https://github.com/silvercottage/clearheart/commit/ac0e60d3758de2b202266c045e53f8d8629a081f) — [@sgkens](https://github.com/sgkens))
- feat(settings): add Customize section with selectable accent color ([9a133dd](https://github.com/silvercottage/clearheart/commit/9a133dde4eaf6500602007c39e0f22a617ba9d36) — [@sgkens](https://github.com/sgkens))
- feat(profile): add patient gender field and remove hardcoded female pronouns ([6822125](https://github.com/silvercottage/clearheart/commit/682212582dd08d2c91b1efeeed144392dd4a055b) — [@sgkens](https://github.com/sgkens))

### Fixes
- fix(ui): set LogReadingModal default BP values to 118/76 (Normal) ([eb8c90a](https://github.com/silvercottage/clearheart/commit/eb8c90a1bfb008a5fe282d549d6c503aa61af1cd) — [@sgkens](https://github.com/sgkens))

### Other
- chore: update changelog ([d749a6c](https://github.com/silvercottage/clearheart/commit/d749a6c0ae19b47808ffcdf20bc727b15c4c4de0) — [@sgkens](https://github.com/sgkens))
- chore(ui): remove ApexCharts label from user-facing Trends heading ([03889f5](https://github.com/silvercottage/clearheart/commit/03889f52f6e9ff86a1bbf381ac2cc698be22e41a) — [@sgkens](https://github.com/sgkens))
- chore: remove unused metadata.json, og filler tags, and vibe-coded comments ([987bd2e](https://github.com/silvercottage/clearheart/commit/987bd2eef6d72b19630feab086a537a4f0aed45e) — [@sgkens](https://github.com/sgkens))
- chore(profile): simplify gender options to Prefer not to say, Female, Male ([05f3be2](https://github.com/silvercottage/clearheart/commit/05f3be2e0e1ec9e73f13bdc5b8ad2c766c836ffd) — [@sgkens](https://github.com/sgkens))
- style(layout): make app full-width across header, main, and footer ([0f8e037](https://github.com/silvercottage/clearheart/commit/0f8e037cf6cd4374ad689cfd529630768249c3d8) — [@sgkens](https://github.com/sgkens))
- chore(docker): add docker/compose.yml for hub pulls and rename local build to docker-compose-build.yml ([ec7c11f](https://github.com/silvercottage/clearheart/commit/ec7c11fc88fa554a99aaed8596259f0990817245) — [@sgkens](https://github.com/sgkens))
- chore(release): update version to 0.2.1 and document docker pull tags ([fbf422a](https://github.com/silvercottage/clearheart/commit/fbf422aa343134b2436f9e83deb64f10be84f480) — [@sgkens](https://github.com/sgkens))

## v0.2.1-release

> 2026-12-27

### Other
- ci(docker): keep v prefix on Docker release tag (e.g. v0.2.0) ([f7410eb](https://github.com/silvercottage/clearheart/commit/f7410ebc5acbf98c4ba9ed5f66fc483ba049992d) — [@sgkens](https://github.com/sgkens))
- ci(docker): strip v and -release suffix explicitly for Docker tag ([16d3c1e](https://github.com/silvercottage/clearheart/commit/16d3c1e39d3bcd64c5a636c6beb232cb6bd4a9db) — [@sgkens](https://github.com/sgkens))

## v0.2.0-release

> 2026-12-27

### Other
- chore(docs): update changlog ([e856c63](https://github.com/silvercottage/clearheart/commit/e856c639420d91629ced1123dc1006b810c72423) — [@sgkens](https://github.com/sgkens))
- chore: removed un-needed metadata in docker readme ([e62c3b1](https://github.com/silvercottage/clearheart/commit/e62c3b10e36842e2ee608e029dcc6b5ddc83d34e) — [@sgkens](https://github.com/sgkens))
- ci(docker): publish only semver 0.0.0 and latest tag streams ([8554224](https://github.com/silvercottage/clearheart/commit/855422492696e7272c9042f0dd5e137f3054c78f) — [@sgkens](https://github.com/sgkens))
- ci(docker): publish only on v*.*.*-release tags ([31aca7f](https://github.com/silvercottage/clearheart/commit/31aca7f7acce9a85b19294d76b321b2f90575eb9) — [@sgkens](https://github.com/sgkens))
- chore: update docker hub user name for ci ([8eae239](https://github.com/silvercottage/clearheart/commit/8eae239f7b349d9c0b49beb74fe8b4f33f88d818) — [@sgkens](https://github.com/sgkens))
- chore: update changelog ([68f9d73](https://github.com/silvercottage/clearheart/commit/68f9d73880fefb4e29791548017818aae2cdff27) — [@sgkens](https://github.com/sgkens))

## v0.1.0

> 2026-12-27

### Features
- feat(import): extract medication name and dosage from CSV/JSON imports ([2763b15](https://github.com/silvercottage/clearheart/commit/2763b1582562daa5adb585845dadb88ab3377cec) — [@sgkens](https://github.com/sgkens))
- feat(core): adding 0.1.0 concept ([d183b7d](https://github.com/silvercottage/clearheart/commit/d183b7de55d1ebefc05f13459788ab49edcd680e) — [@sgkens](https://github.com/sgkens))

### Documentation
- docs: audit README.md and README-docker.md in Silver Cottage voice ([81dfffd](https://github.com/silvercottage/clearheart/commit/81dfffd392e711160193e7a359a859ab7b8d74fe) — [@sgkens](https://github.com/sgkens))

### Other
- ci(docker): update Docker namespace to silvercottage/clearheart ([dddc9f4](https://github.com/silvercottage/clearheart/commit/dddc9f4797086272142745a46f0ea5256c838d88) — [@sgkens](https://github.com/sgkens))
- chore(license): add MIT license and shields.io badges ([3319bf7](https://github.com/silvercottage/clearheart/commit/3319bf75ca79ec27b91f71d37cc7bb65da5453af) — [@sgkens](https://github.com/sgkens))
- chore(docker): map clearheart_data named volume to ./data ([cbd27c4](https://github.com/silvercottage/clearheart/commit/cbd27c4f3b06aecbcb01f9a13d386e5e852bcd62) — [@sgkens](https://github.com/sgkens))
- chore(docker): use local ./data bind mount for SQLite persistence ([b367374](https://github.com/silvercottage/clearheart/commit/b367374b6870ef9f788447bb9f624d542cfdc160) — [@sgkens](https://github.com/sgkens))
- ci(docker): add GitHub Actions workflow and README-docker.md ([48eebda](https://github.com/silvercottage/clearheart/commit/48eebda10a969d7e6853bffb06780be83fa17a8d) — [@sgkens](https://github.com/sgkens))
- chore(release): prepare ClearHeart 0.1.0 for release ([e26c30d](https://github.com/silvercottage/clearheart/commit/e26c30de75fc8918d205ff8a09315b9e6f2df237) — [@sgkens](https://github.com/sgkens))
- chore: update env and bun lock ([2fc306f](https://github.com/silvercottage/clearheart/commit/2fc306f8e7ac3df3d2e44055d790ee309f134daf) — [@sgkens](https://github.com/sgkens))

