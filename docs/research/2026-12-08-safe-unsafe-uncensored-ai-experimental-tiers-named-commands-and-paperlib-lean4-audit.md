# Safe / Unsafe / Uncensored AI experimental tiers, named-command lineage, and PaperLib Lean 4 corpus audit

- **Date:** 2026-12-08
- **Author:** Lior (Gemini / Antigravity)
- **Source ferry:** `memory/lior/cli/gemini/conversations/2026-12-08-aaron-google-ai-mode-pqc-itron-patent-named-commands-trimodal-cpt-dbsp-safe-unsafe-uncensored-ai-aaron-forwarded.md`
- **Register:** Mixed — Lean 4 measurements and `SchemaEvolution.lean` discharge are **PROVEN**; experimental tier taxonomy and PaperLib comparison are **DESIGNED / DIRECTIONAL**.

---

## 1. Three experimental AI tiers (operationalizing safety as a kernel property)

Aaron's 2026-12-08 commentary frames **Safe AI**, **Unsafe AI**, and **Uncensored AI** not as marketing labels or prompt-refusal postures, but as **three explicit experimental categories** with distinct verification boundaries:

| Experimental tier | Formal boundary                                                                                                          | Allowed substrate                                                           | Role in Zeta experiments                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **Safe AI**       | Zero `sorry`s in its reasoning (`#print axioms` free of `sorryAx`, zero custom axioms) + capability-gated named commands | Shared kernel, `roms-safe/`, `main`                                         | Ground-truth oracle, promotion gate, production commit tier               |
| **Unsafe AI**     | `sorry`-permitted speculative fast path; unproven heuristics and candidate optimizations allowed                         | Isolated time-accelerated branches (`ChaosEnv`, worktrees, sandboxed cells) | High-velocity hypothesis generation, proof sketching, optimization search |
| **Uncensored AI** | Stripped of refusal filters for unconstrained adversarial probing, exploit discovery, and boundary stress-testing        | Quarantined sandbox only; zero direct write authority                       | Red-team / adversary discovering failure classes polite models skip       |

**Conversion metric (for `081M1Z63YMC087G0R003N5FH9X` / bounded-decisions experiments):** track the fraction of **Unsafe AI** candidates successfully discharged into **Safe AI** (zero-`sorry`) artifacts, and the fraction of **Uncensored AI** probes that expose real invariant violations before promotion.

---

## 2. Two architectural principles sharpened from the ferry

1. **Named-command boundary lineage (`US20180109563A1`, Aaron Stainback & Chris Higgins, Itron, granted 2020-11-10):**
   An unrestricted outbound reverse tunnel (WebSocket / TCP hole punch capable of DNS spoofing and arbitrary LAN packet forwarding) becomes safe for critical infrastructure specifically when the wire protocol is narrowed to **pre-downloaded, named commands only** — separating supply-chain staging from runtime invocation. In Zeta, this is the exact ancestor of capability-tagged plugins, `Safety/ChildFloor.lean` (proposing is not authorization), and "ZetaID is a pointer, not authority" (`docs/ROADMAP.md`).
2. **Tri-modal modules & auditable hubs in scale-free networks:**
   Centralized and decentralized modes are not an ideological binary. **Transparent, auditable centralized hubs** (emitting cryptographic proofs / verifiable logs) fit naturally into scale-free networks as low-hop fast paths. **Decentralized coordination wins specifically where hubs obfuscate** — turning topology choice into a measurable auditability boundary rather than a static assumption.
3. **Never collapse uncertainty → commutative observations + Poly-DB Futamura:**
   Keeping row-level uncertainty intact (Bayesian sufficient statistics, Z-set weights, CRDTs) makes out-of-order observations commutative over an append-only Data Vault Raw Vault (`docs/DATA-VAULT-2-STANDARDS.md`), letting updated generator functions retroactively re-interpret immutable history ("the future forgives the past") while Futamura projections (`Cogen` / `MixCogen`) delay concrete database binding until specialization time.

---

## 3. Direct Lean 4 corpus audit vs DeepMind Formal Papers (`PaperLib`)

External web search could not inspect Zeta's `src/Core.Lean4/` subdirectories. Direct measurement of the live tree (`53b1ca167d` + this sweep):

- **Total Lean 4 source files:** **63 `.lean` files** across `src/Core.Lean4/` (62) and `src/Core.Lean4.Cslib/` (1).
- **Custom `axiom` declarations:** **0** across all 63 files.
- **`sorry` audit (before → after this sweep):**
  1. `src/Core.Lean4/Lean4/SchemaEvolution.lean` — **DISCHARGED (`sorry` removed, 2026-12-08)**.
     - Inspection revealed the old `sorry` on `disjoint_deltas_commute` was masking a **false** list-equality statement (`consolidate` preserves first-seen insertion order, so `["a", "b"] ≠ ["b", "a"]`).
     - Added axiom-free counterexample `disjoint_deltas_unsorted_list_neq`, proved unconditional Z-set weight commutativity `deltas_commute_weights`, and proved active-field equivalence `disjoint_deltas_commute` sorry-free with zero warnings. Updated `.github/workflows/lean-proof.yml` to audit all five declarations against `sorryAx`.
  2. `src/Core.Lean4/Lean4/FinDataProcessing.lean:510` — **1 remaining open `sorry` across the entire 63-file corpus**:
     - `MarkovChain.logRatio_eq_mutualInfo_diff` (blocking the headline Data-Processing Inequality `dataProcessing : I(X; Z) ≤ I(X; Y)`).
     - Pure Mathlib `Finset` / `Real.log` bookkeeping (13 supporting lemmas in the file are already audited sorry-free); not edited here because Mathlib `.lake` oleans are not cached locally in this offline/TLS-restricted environment.

### What in `src/Core.Lean4/` is genuinely distinctive next to `PaperLib`

1. **DBSP incremental stream calculus (`Lean4/DbspChainRule.lean`, `Lean4/DbspOperators.lean`, `Lean4/ZSetCopyComonoid.lean`):**
   Formalizes Budiu et al.'s `Q^Δ = D ∘ Q ∘ I`, `I ∘ D = id`, `D ∘ I = id`, and a four-tier operator stratification (`IsLinear`, `IsCausal`, `IsTimeInvariant`, `IsPointwiseLinear`) — bridging database theory and stream algebra not yet standard in `PaperLib` / `cslib`.
2. **Anti-vacuity witnesses (`Lean4/VonNeumannTraceWitness.lean`) beside ported theorems (`Zeta23/LinAlg/*.lean`):**
   Explicitly demonstrates why zero-`sorry` is necessary but _insufficient_ — pairing ported linear-algebra inequalities with concrete non-commuting pairs, tightness attainments, and machine-checked refutations of mutated statements.
3. **Physics-and-information-theory-to-systems bridges (`Lean4/LandauerFloor.lean`, `Lean4/LightTimeAsymmetry.lean`, `Lean4/MalamentHogarthBoundedTick.lean`, `Lean4/Meno*.lean`, `ImaginaryStack/ErasureDistance.lean`, `Privacy/IdentityForcesPrivacy.lean`, `Safety/ChildFloor.lean`):**
   Connects erasure bounds, braided monoidal twists, Reed–Solomon `[16,12]` distance-5 erasure recovery, Leibniz-indiscernibility privacy necessity (axiom-free), and inspect-before-execute policy gates directly to executable F#/TypeScript/Rust oracles.
4. **Honest provenance & explicit `sorry` quarantine:**
   Like `PaperLib`'s assumption tracking, `.github/workflows/lean-proof.yml` enforces per-declaration `#print axioms` checks denying `sorryAx` so regressions fail CI loudly while honestly naming the single remaining open obligation (`FinDataProcessing.lean:510`).
