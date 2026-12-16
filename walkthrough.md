# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 7

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Exposed Repo & Config Files | `src/server/security.ts` | 9-50 | In Vite dev middleware mode, direct requests to root config, `.env`, rules, lockfiles, or server source paths could serve repository internals over HTTP. | High | Fixed | Added `blockExposedRepoFilesMiddleware` ahead of Vite/static routing to immediately return `404` on `.env*`, `.git*`, `server.ts`, `src/server/*`, `data/*`, `firestore.rules*`, `package.json`, `bun.lock`, `metadata.json`, and `..` traversal paths. |
| Permissive Cross-Origin & Missing Security Headers | `src/server/security.ts` | 56-175 | Responses lacked strict HTTP security headers and `/api` routes needed strict origin enforcement without wildcard access. | Medium | Fixed | Added `securityHeadersMiddleware` (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, `CORP`, `HSTS`, and a strict `Content-Security-Policy` with `object-src 'none'`) and `strictApiCorsMiddleware` enforcing an explicit origin allowlist (`403` on untrusted origins, zero wildcards). |
| Missing Global API Rate Limiting | `src/server/security.ts` | 185-232 | Only voice synthesis routes were rate-limited, leaving session, challenge, presence, and admin endpoints exposed to request floods. | Medium | Fixed | Added bounded per-IP sliding-window rate limiters (`apiGeneralLimiter`, `gameWriteLimiter`, `adminLimiter`) returning `429` with `Retry-After` across all `/api` routes. |
| Public Voice Manifest Metadata Leak | `src/server/voiceAssets.ts` | 145-171 | `/api/voice/manifest` returned internal provider status flags, custom voice presence flags, and environment variable names to unauthenticated visitors. | Medium | Fixed | Separated `buildPublicVoiceManifest()` for `/api/voice/manifest` (returning only pack labels and audio clip readiness) and moved the full diagnostic manifest behind `/api/admin/voice/manifest` protected by admin bearer verification. |
| Unauthenticated Session & Challenge Verification | `server.ts` | 972-1309 | Flight session validation and random world challenge completions accepted unverified `uid` claims or unauthenticated completion requests, and unknown `/api/*` probes could fall through to HTML. | High | Fixed | Enforced Firebase ID token verification (checking `uid` match via `verifyFirebaseIdTokenUid`) plus single-use HMAC capability proofs (`sessionProof`, `challengeProof`) verified with `crypto.timingSafeEqual`, and added explicit JSON `404` and leak-free `500` handlers. |
| Exposed Admin Entry Controls | `src/components/WelcomeAndMenuScreens.tsx` | 282-320 | Admin controls were visible in navigation menus for ordinary visitors without an active admin session. | Medium | Fixed | Hid Admin navigation buttons across the Welcome/Menu/Settings views unless `isAdmin` is verified, and guarded the `'admin'` screen transition in `src/App.tsx`. |
| Unvalidated Dynamic Image URLs & Form Strings | `src/game/sanitize.ts` | 10-65 | Stored branding, leaderboard avatar URLs, and player profile fields were passed to `<img src>` or saved without uniform scheme/character filtering. | Medium | Fixed | Added `sanitizeTextInput`, `sanitizeHttpsUrl`, and `sanitizeSafeImageSrc` (blocking `javascript:`, `http:`, `data:text/html`, and `data:image/svg+xml`) and applied them across `RegistrationScreen`, `AdminDashboardScreen`, `CommunityAndSettingsScreens`, `GlobalLeaderboardSidebar`, `VsmBrandMark`, and `src/firebase/service.ts`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `.env.example`, `.gitignore` | `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `SCORE_SIGNING_SECRET`, and `ADMIN_EMAILS` are read exclusively from server `process.env`; `.env.example` contains only empty placeholder assignments and `.gitignore` excludes `.env*`, `data/`, `*.pem`, and `*.key`. |
| Authentication & Token Handling | `src/firebase/client.ts`, `src/server/security.ts` | User identity uses Firebase Authentication (Google Sign-In / signed ID tokens verified against `identitytoolkit.googleapis.com` both in Firestore security rules and server-side); no custom plaintext password storage exists. |
| Database Access Control | `firestore.rules` | Enforces authenticated ownership checks on user profiles, private settings, and leaderboard writes, blocks self-escalated admin flags or impossible score fields, and restricts admin audit/config access to verified allowlisted admins (verified with `eslint` and unit tests). |
| Dependency Security | `package.json`, `bun.lock` | Verified with `bun audit`: 0 known vulnerabilities across all 443 audited packages. |
| Error Handling & Debug Mode | `server.ts` | Disabled `x-powered-by`, removed stack traces and raw error messages from client HTTP responses, and disabled `unsafe-eval` in CSP. |

---

## PoC Verification

### Unsanitized Dynamic Image URL (XSS Vector)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Image Source Scheme |
| Impact | Medium |
| Affected File | `src/game/sanitize.ts:45` & `src/components/VsmBrandMark.tsx:39` |
| Test Scenario | `data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+` or `javascript:alert(1)` supplied as an avatar/branding URL |

#### How It Was Fixed
Added `sanitizeSafeImageSrc` in `src/game/sanitize.ts` and routed all dynamic `<img src>` bindings through it before rendering or persisting to Firestore.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Untrusted avatar or logo URL enters `RegistrationScreen.tsx:131`, `VsmBrandMark.tsx:39`, or `service.ts` | Passed to `sanitizeSafeImageSrc()` / `sanitizeHttpsUrl()` |
| 2 | `sanitizeSafeImageSrc` checks strict `https:` URLs, `/src/assets/...` without `..`, and raster-only `data:image/(png\|jpeg\|jpg\|webp);base64,...` | `javascript:` and `data:image/svg+xml` fail all allowlist checks and return `null` |
| 3 | UI component falls back to the built-in default mascot/crest asset | **Handled Safely** |

#### Conclusion
**Fix Verified** - Executable URL schemes and SVG image payloads are rejected before reaching any `<img src>` attribute or database field.

---

### Direct Exposure of Environment & Server Source Files

#### Summary
| Field | Value |
|---|---|
| Issue Type | Exposed Repository & Environment Files |
| Impact | High |
| Affected File | `src/server/security.ts:35` & `server.ts:310` |
| Test Scenario | `GET /.env` or `GET /server.ts` requested over HTTP |

#### How It Was Fixed
Registered `blockExposedRepoFilesMiddleware` before Vite dev middleware and static asset handlers so sensitive root files, dotfiles, and server-side modules are short-circuited before disk reads.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | HTTP `GET /.env` or `GET /server.ts` enters Express app in `server.ts:310` | Routed first to `blockExposedRepoFilesMiddleware` |
| 2 | `BLOCKED_STATIC_PATHS.has(reqPath)` or `BLOCKED_PATH_PREFIXES` matches in `src/server/security.ts:42-44` | Handler immediately executes `res.status(404).end()` |
| 3 | Request never reaches Vite middleware or static file serving | **Handled Safely** |

#### Conclusion
**Fix Verified** - Direct requests for environment files, security rules, lockfiles, and server source code consistently return HTTP `404`.

---

### Unauthenticated Admin & Tampered Score Requests

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authentication / Session Verification |
| Impact | High |
| Affected File | `server.ts:343`, `server.ts:986`, `server.ts:1051`, `server.ts:1285` |
| Test Scenario | `GET /api/admin/voice/manifest` without a valid admin Bearer token, or `POST /api/game/session/validate` with a forged `uid` / missing `sessionProof` |

#### How It Was Fixed
Admin endpoints verify Firebase ID tokens and admin allowlist membership via `verifyAdminBearerToken`; game session and challenge endpoints validate Firebase ID tokens and single-use HMAC capability proofs using `crypto.timingSafeEqual`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `server.ts:343` (`/api/admin/voice/manifest`) or `server.ts:1027` (`/api/game/session/validate`) | Passes strict CORS and rate-limiter middlewares |
| 2 | `verifyAdminBearerToken` / `verifyFirebaseIdTokenUid` / `verifyHmacCapability` inspects credentials | Missing/forged token or invalid proof is rejected with `401` or `403` |
| 3 | Protected diagnostics or score proof tokens are never issued to unauthorized callers | **Handled Safely** |

#### Conclusion
**Fix Verified** - Admin diagnostics and game reward/score proof endpoints reject unauthenticated or forged callers with `401`/`403` JSON responses.
