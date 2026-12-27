# Triangle 2027 Outreach Package — `Mod_ℤ`, `Bool³` / SQL `NULL`, and Lean 4 Conservation Laws

Compact, reproducible demo and outreach bundle for sharing Zeta's `Bool³ → Option Bool → ZSet (Mod_ℤ)` boundary work with local Research Triangle meetups (January 2027) and external DBSP / Lean 4 / ACT / ZK communities.

## Reproducible artifacts (verify locally)

| Artifact                                                                                                             | What it proves / demonstrates                                                                                                                                                                                                                                    | Run command                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [SqlNullZSetLift.lean](../../../src/Core.Lean4/Lean4/SqlNullZSetLift.lean)                                           | Pure Lean 4 core (zero Mathlib deps, zero `sorry`, zero custom axioms): `Bool³ ⇄ Option Bool` bijection, `liftZ` 3→2 collapse, broken negation functoriality on `NULL`, broken monad left-identity under premature collapse, ghost-tick cancellation in `Mod_ℤ`. | `lean src/Core.Lean4/Lean4/SqlNullZSetLift.lean`                                                                                                                           |
| [ZSet.SqlNullBoundary.Property.Tests.fs](../../../tests/Tests.FSharp/Algebra/ZSet.SqlNullBoundary.Property.Tests.fs) | Executable F# + FsCheck property tests on Zeta's real `ZSet<'K>` and `Predicate3`: `+w / -w` ghost-tick cancellation, `distinct (i + d) = distinct i + distinctIncremental i d`, SQL two-branch `NULL` loss vs 3-way conservation (`zT + zF + zN = z`).          | `dotnet test tests/Tests.FSharp/Tests.FSharp.fsproj --filter "FullyQualifiedName~SqlNullBoundary\|FullyQualifiedName~Predicate3Tests\|FullyQualifiedName~TriBooleanTests"` |

CI regression gate: all six `SqlNullZSetLift.lean` declarations are audited against `sorryAx` and `Unknown constant` in `.github/workflows/lean-proof.yml`.

---

## Local Triangle runway (January 2027)

### 1. Code Club RDU — Lightning Talk (Thu, Jan 7, 2027)

- **Where & When:** Atomic Object, 150 Fayetteville St, Suite 400, Raleigh, NC — 5:30 PM to 7:00 PM EST.
- **Format:** 15-minute live terminal "Share & Tell" (anti-recruiter, craft-focused).
- **Title:** *How SQL `NULL` and Zero-Weight Ghost Ticks Break State Conservation (and How `Mod*ℤ` Fixes It)\_
- **Contact warning:** Do **not** use the hallucinated `rdc-roblox-dev-club` Discord invite that appears in some search summaries. Message organizer Jordan Booker via Meetup (`https://www.meetup.com/code-club-rdu/`) or grab the current invite directly from `https://codeclubrdu.com/`.

**Ready-to-paste Discord pitch:**

> Hey! I'd love to claim a 15-minute lightning slot for Jan 7 if the agenda is still open. Title: **"How SQL `NULL` and Zero-Weight Ghost Ticks Break State Conservation (and How `Mod_ℤ` Fixes It)"** — a live terminal demo in F# + Lean 4 showing how premature `NULL → false` collapse breaks both monad laws and `WHERE p ∪ WHERE NOT p` row conservation, plus how signed `ZSet` weights (`+w / -w`) eliminate ghost-tick state exploits. Zero slides, ~60 lines of pure Lean 4 and runnable FsCheck properties.

**15-minute live demo outline:**

1. **0:00–2:00 — The Hook:** Why `WHERE p` + `WHERE NOT p` silently drops rows in SQL, and why `+7 / -7` ghost ticks matter in incremental engines and ledgers.
2. **2:00–6:00 — The Lean 4 Proof (`SqlNullZSetLift.lean`):** Run `lean src/Core.Lean4/Lean4/SqlNullZSetLift.lean`. Walk through `sqlWhere_breaks_negation_functoriality` and `sqlWhere_breaks_monad_left_identity` vs strict `Option.bind`.
3. **6:00–12:00 — The F# Runtime (`ZSet.SqlNullBoundary.Property.Tests.fs`):** Run the `dotnet test` command live. Show the two `[<Fact>]` exploit witnesses and the three FsCheck `[<Property>]` laws (`zT + zF + zN = z`, `distinct` incrementalization, ghost cancellation).
4. **12:00–15:00 — Takeaway & Q&A:** Delay the 3→2 collapse until the terminal boundary; keep uncertainty explicit in the row type.

### 2. Triangle Developers — Hallway Testing (Tue, Jan 12, 2027)

- **Where & When:** Hi-Wire Brewing, 800 Taylor St, Durham, NC — 6:00 PM EST (Durham Social Hack Night).
- **Goal:** Informal laptop walkthrough with backend, distributed-systems, and database engineers before pitching a full-length talk.
- **Prep checklist:**
  - Pre-build `Tests.FSharp.dll` so `dotnet test --no-build --filter "FullyQualifiedName~SqlNullBoundary"` runs offline in ~1s.
  - Keep `SqlNullZSetLift.lean` open beside `ZSet.SqlNullBoundary.Property.Tests.fs` for side-by-side comparison.

### 3. Triangle BitDevs — Socratic Seminar (Wed, Jan 13, 2027)

- **Where & When:** Fidelity Investments Corporate Office, 100 New Millennium Way, RTP/Durham, NC — 6:00 PM EST.
- **RSVP / Submit:** Luma (`https://luma.com/trianglebitdevs`) or `@TriangleBitDevs` on X / Nostr (`trianglebitdevs@getalby.com`).

**Ready-to-submit 2-bullet Socratic topic:**

- **Conservation laws & boundary exploits (`Mod_ℤ` vs UTXO accounting):** Mapping UTXO signed-input/output conservation to DBSP `ZSet` (`+w / -w` cancellation, zero-suppression ghost transitions, and why non-linear boundary operators like `distinct`/thresholds break if intermediate overflows or cancellations aren't gated).
- **Machine-checked boundary proofs (Lean 4 + F#):** Short live artifact (`SqlNullZSetLift.lean`, zero Mathlib deps, zero `sorry`) showing how premature 3→2 collapse breaks functoriality and monad laws, plus FsCheck tests defending the runtime invariant.

---

## External research & formal-methods outreach map

| Community / Researchers                                                                    | Technical angle to lead with                                                                                                                                                                                              | Concrete artifact link                                                                         |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **DBSP / Feldera authors** (Mihai Budiu, Frank McSherry, Leonid Ryzhyk, Val Tannen)        | F#/.NET realization of `Mod_ℤ` streaming calculus; non-linear `distinct` (`H`) boundary checks and signed-overflow / ghost-tick invariants; zero-`sorry` Lean 4 companion (`DbspChainRule.lean`, `SchemaEvolution.lean`). | `ZSet.SqlNullBoundary.Property.Tests.fs` + `src/Core.Lean4/Lean4/DbspChainRule.lean`           |
| **Lean Zulip** (Category Theory & CS streams)                                              | Compact, Mathlib-free Lean 4 proof pinning down where `Bool³ ⇄ Option Bool → ℤ` loses negation functoriality and monad left-identity when collapsed early.                                                                | `src/Core.Lean4/Lean4/SqlNullZSetLift.lean`                                                    |
| **Applied Category Theory / Topos Institute** (e.g., David Spivak, Brendan Fong)           | Bridging `Bool³` cubes, SQL `NULL` pseudo-monads, and `Mod_ℤ` sheaves/Z-sets across multi-world / multi-agent game state machines.                                                                                        | `SqlNullZSetLift.lean` + `ZSet.SqlNullBoundary.Property.Tests.fs`                              |
| **Duke iiD Formalization of Mathematics / UNC Geometric Methods in Representation Theory** | Local Research Triangle academic seminars for Lean 4 formalization and higher/applied category theory tie-ins.                                                                                                            | `SqlNullZSetLift.lean` + `SchemaEvolution.lean`                                                |
| **ZK / zkVM engineers** (RISC Zero / SP1 builders)                                         | Zero-suppression ghost transitions and signed-overflow boundaries where mismatch between `Mod_ℤ` conservation laws and runtime execution becomes a soundness bug.                                                         | `ZSet.SqlNullBoundary.Property.Tests.fs` + `tests/Tests.FSharp/Algebra/ZSet.Overflow.Tests.fs` |
| **Research Triangle AI (RTAI) & RTP Open Source Meetup**                                   | AI-assisted formal verification: using Lean 4 zero-`sorry` axiom gates and F# property oracles to ground LLM structural claims in reproducible code.                                                                      | `SqlNullZSetLift.lean` + `.github/workflows/lean-proof.yml`                                    |

---

## Speaker guide — Conservation Theory & Conversation Theory

### Four conservation laws (the core talk)

Every boundary exploit in a database, ledger, or game state machine is a **conservation violation** — mass (rows, tokens, votes, state) silently created or silently destroyed.

1. **Law 1 — Signed-Weight Conservation (`Mod_ℤ` / UTXO accounting):**
   `state_t = state_0 + Σ Δ_i`, with `Δ + (−Δ) = 0`. You never mutate or erase a past entry; you emit a `−w` retraction (antiparticle) and let addition cancel it.
   - _Boundary hack blocked:_ `+w / −w` ghost ticks cancel cleanly to zero (`zWeight_cancel_ghost_tick` in `SqlNullZSetLift.lean`; `ZSet.ofSeq [ (k, w); (k, -w) ]` → `ZSet.Empty` and empty `distinctIncremental` in `ZSet.SqlNullBoundary.Property.Tests.fs`).
2. **Law 2 — Partition Conservation (SQL `NULL` & the monad break):**
   Partitioning a ledger `z` by a boolean predicate `p` requires `z = z_p + z_¬p`. Because SQL predicates live in Kleene 3-valued logic (`Bool³ ⇄ Option Bool`), `WHERE` collapses both `some false` and `none` to weight `0`, and `NOT NULL` stays `NULL` — so `WHERE p` + `WHERE NOT p` silently drops every `NULL` row (`zT + zF ≠ z`).
   - _Algebraic root cause:_ inside `Option Bool`, `Option.bind` obeys strict monad laws (`some false >>= not = some true`). Prematurely collapsing through `sqlSelect` inside a pipeline breaks left-identity (`sqlWhere_breaks_monad_left_identity`).
   - _Fix:_ keep `Tri.T | Tri.F | Tri.N` explicit in `Predicate3` until the terminal boundary so 3-way conservation (`z = zT + zF + zN`) holds unconditionally; SQL's 2-branch split matches `z` iff `zN.IsEmpty`.
3. **Law 3 — Non-Linear Operator Conservation (`Q^Δ = D ∘ Q ∘ I`):**
   Linear operators preserve conservation automatically, but non-linear ones (`distinct`, thresholds, caps) do not. DBSP incrementalization restores exact equivalence: `ZSet.distinct (i + d) = ZSet.distinct i + ZSet.distinctIncremental i d`, emitting `+1`/`−1` only on `0 ↔ >0` crossings with `Checked.(+)` so signed overflow cannot silently wrap into a fake deletion (the exact soundness boundary ZK/zkVM builders care about).
4. **Law 4 — Symmetry, Reversibility, and Honest Limits for Q&A:**
   Append-only history + signed retractions preserve information ("the future forgives the past" via updated projections, not erasure), and commutative `Mod_ℤ` addition makes out-of-order delivery converge (`deltas_commute_weights` in `SchemaEvolution.lean`).
   - _Honest Q&A boundary_ (per `docs/research/2026-08-13-zset-as-reflection-cpt-and-the-minus-one-antiparticle-aaron-forwarded.md`): we borrow the **algebraic discipline** (reversibility, antiparticle retractions, conserved sums), not a claim that SQL tables are relativistic quantum fields. `distinct` and `sqlSelect` are deliberately non-invertible collapses — which is why Zeta pushes them to the outermost boundary and locks them with Lean 4 + FsCheck.

### Gordon Pask's Conversation Theory connection

In cybernetics, Gordon Pask's **Conversation Theory** models how autonomous participants (`P-individuals`) reach verifiable shared understanding without collapsing into one mind: agreement is proven by independent reconstruction (**teachback**), and divergence between reconstructions is signal, not noise.

- `Bool³` (`Tri.N`) keeps unresolved disagreement explicit instead of forcing a premature `True`/`False` vote.
- Zeta's multi-oracle discipline (Lean 4 proof oracle + F# FsCheck runtime oracle + diverse AI personas) operationalizes automated teachback: two independent derivations of the same invariant must agree, and divergence exposes real defects (e.g., catching the false unsorted-list equality in `SchemaEvolution.lean` and the SQL `NULL` vanishing-row bug).

### One-line stage takeaway (Jan 7 / Jan 13)

> "Every database or protocol exploit is a broken conservation law: rows silently vanishing under SQL `NULL`, or phantom transitions firing on `+k/−k` ghost ticks. Put state changes in `Mod_ℤ`, keep uncertainty 3-valued until the terminal boundary, and check both the algebra (Lean 4) and the runtime (FsCheck) so conservation can't silently break."
