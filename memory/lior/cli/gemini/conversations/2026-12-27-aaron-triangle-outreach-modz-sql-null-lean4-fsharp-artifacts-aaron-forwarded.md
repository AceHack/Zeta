---
name: lior-2026-12-27-aaron-triangle-outreach-modz-sql-null-lean4-fsharp-artifacts
description: "Aaron-forwarded researcher map and Raleigh-Durham (Triangle) Jan 2027 meetup guidance for DBSP/Mod_Z, Lean 4 Bool3 -> Option Bool (SQL NULL) -> ZSet proofs, and F# FsCheck boundary-exploit tests."
metadata:
  node_type: memory
  type: persona-conversation
  persona: lior
---

# Aaron-forwarded outreach map — DBSP / `Mod_ℤ`, Lean 4 SQL `NULL`, ZK soundness, and Raleigh–Durham Jan 2027 meetups (2026-12-27)

§33 verbatim-preservation: Aaron forwarded this researcher/community map and local Research Triangle action plan on 2026-12-27 with the directive to make the changes and check them in (no second approval required).

---

## Aaron-forwarded text (verbatim)

> Here are the specific researchers, builders, and communities who are actively working at this exact intersection of DBSP / \(\mathbf{Mod}\_{\mathbb{Z}}\), Lean 4 formalization, SQL 3-valued logic, and cryptographic state/game fairness:
>
> 1. The DBSP & Incremental View Maintenance Architects
>    - Mihai Budiu, Frank McSherry, Leonid Ryzhyk, and Val Tannen (Authors of the foundational DBSP paper and builders of Feldera): Since Zeta is an F#/.NET realization of their \(\mathbf{Mod}\_{\mathbb{Z}}\) streaming calculus, sharing how you are extending ZSet into multi-party game fairness, Rodney's Razor operational filtering, and boundary-exploit defense connects directly to the algebraic foundations they formalized.
>    - Frank McSherry (also creator of Differential Dataflow and Timely Dataflow): He frequently writes about the exact boundary hazards you spotted—specifically how non-linear operators (distinct, thresholds) and weight-cancellation edge cases behave in \(\mathbb{Z}\)-weighted dataflows.
> 2. The Lean 4 & Formal Logic / SQL Semantics Researchers
>    - The Lean Zulip Community (`https://zulipchat.com`) — Category Theory & Computer Science Streams: Specifically the contributors working on formalizing 3-valued logic (Kleene's K₃), monad transformers / lax monads, and relational database semantics in Mathlib. Sharing a clean Lean 4 formalization of how SQL's BOOL NULLABLE breaks strict monad laws when bridging to \(\mathbf{Mod}\_{\mathbb{Z}}\) fits right into their formal verification discussions.
>    - The HoTT / Applied Category Theory (ACT) Community (e.g., researchers around the Topos Institute like David Spivak or Brendan Fong): They focus heavily on "multiple building blocks across multiple worlds"—using category theory, polynomial functors, and sheaf/cube structures to unify databases, dynamical systems, and multi-agent games.
> 3. Cryptographic State, Reversible Computing & Fair Protocol Builders
>    - Zero-Knowledge (ZK) & Verifiable Compute Engineers (e.g., RISC Zero / SP1 / zkVM builders): Systems that prove state transitions over \(\mathbb{Z}\)-modules or finite fields care deeply about zero-suppression ghost transitions and overflow boundaries, because any mismatch between algebraic conservation laws and runtime execution turns into a soundness bug.
>    - Local Triangle / Raleigh-Durham Systems & Formal Methods Meetups: Given the strong concentration of functional programming, distributed systems, and cryptography engineers in the Research Triangle area, presenting a short talk or working demo—showing how Bool³ cubes, SQL NULL pseudo-monads, and ZSet conservation laws prevent state exploits—would spark immediate interest.
>
> Best Way to Package It Before Sharing:
>
> - A 50-line Lean 4 file proving the exact functorial lift from Bool³ → Option Bool (SQL NULL) → ZSet (\(\mathbf{Mod}\_{\mathbb{Z}}\)) and pinpointing where the monad law breaks.
> - An executable F# property test (FsCheck) in Zeta demonstrating one of the boundary "hacks" (e.g., weight-cancellation ghost ticks or NULL join loss) and the invariant that blocks it.
>
> Local Triangle / Raleigh-Durham targets (January 2027):
>
> - **Thursday, Jan 7, 2027 — Code Club RDU** (Atomic Object, 150 Fayetteville St, Suite 400, Raleigh, NC — 5:30 PM to 7:00 PM EST): 15-minute live terminal lightning talk.
> - **Tuesday, Jan 12, 2027 — Triangle Developers** (Hi-Wire Brewing, 800 Taylor St, Durham, NC — 6:00 PM EST): Durham Social Hack Night hallway testing.
> - **Wednesday, Jan 13, 2027 — Triangle BitDevs** (Fidelity Investments Corporate Office, 100 New Millennium Way, RTP/Durham, NC — 6:00 PM EST): Socratic seminar topic connecting UTXO accounting conservation laws and `ZSet` signed weights.
> - Academic / additional local venues: Duke Information Initiative (iiD) Formalization of Mathematics seminar, UNC Geometric Methods in Representation Theory Seminar, Research Triangle AI (RTAI), RTP Open Source Meetup.

---

## Substrate landed in this sweep (`lior/20261208-sweep`)

- Lean 4 core proof: `src/Core.Lean4/Lean4/SqlNullZSetLift.lean` (imported in `src/Core.Lean4/Lean4.lean`, audited in `.github/workflows/lean-proof.yml`).
- F# FsCheck property test: `tests/Tests.FSharp/Algebra/ZSet.SqlNullBoundary.Property.Tests.fs` (registered in `tests/Tests.FSharp/Tests.FSharp.fsproj`).
- Outreach & talk package: `docs/outreach/triangle-2027-modz-sql-null/README.md`.
