# Known Issues

1. **Opposing Walkers Did Not Cross in 120s SwiftShader Window**: `Karthik` & `Divya` stayed `6.4m` apart (`crossedPaths: false`) due to SwiftShader `~12s` effective game-time over 120s and `Divya` encountering cross-street traffic at `x=6.25`.
2. **Vite Dev 504 on First Hit After New Import**: Adding `BufferGeometryUtils.js` triggered 1 `504 (Outdated Optimize Dep)` on initial `4321` load; subsequent reloads are clean.
3. **SkinnedMesh Texture Count (`157 → 508`)**: Caused by Three.js `Skeleton.boneTexture` (`DataTexture` per `SkinnedMesh`, `~14.6` meshes/NPC), not duplicate image textures.
4. **BlenderMCP Not Connected**: `uvx` is available, `mcp-for-blender` is not configured in `~/.gemini/config/mcp_config.json` (by design for localhost-only security until user opts in).
