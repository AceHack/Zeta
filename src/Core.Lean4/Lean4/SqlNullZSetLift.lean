/-
  SqlNullZSetLift.lean — pure Lean 4 core proof (zero Mathlib deps, zero sorry).

  Formalizes the lift:
      Bool³ (Kleene K₃)  ⇄  Option Bool (SQL NULL)  →  ℤ / ZSet (Mod_ℤ)

  And pinpoints two exact boundary defects caused by premature 3→2 collapse:
    1. SQL WHERE breaks negation functoriality on NULL:
       `sqlSelect (Option.map not none) ≠ 1 - sqlSelect none`
       (so `WHERE p` + `WHERE NOT p` silently drops every NULL row).
    2. Prematurely collapsing inside monadic bind breaks left-identity:
       `bindWhereCollapse (some false) (fun b => some (!b)) ≠ some (!false)`
       (whereas `Option.bind` preserves the strict monad law).
    3. Weight-cancellation conservation in Mod_ℤ:
       `zWeight [(k, w), (k, -w)] k = 0` for every key `k` and integer `w`.
-/

namespace Zeta.SqlNullZSetLift

/-- Kleene three-valued Boolean (K₃): definite false, unknown/living-uncertainty, definite true. -/
inductive Bool3 where
  | ff
  | unk
  | tt
  deriving Repr, DecidableEq, BEq

/-- Bijection forward: `Bool³ → Option Bool` (SQL nullable Boolean). -/
def toOptionBool : Bool3 → Option Bool
  | .ff  => some false
  | .unk => none
  | .tt  => some true

/-- Bijection backward: `Option Bool → Bool³`. -/
def ofOptionBool : Option Bool → Bool3
  | some false => .ff
  | none       => .unk
  | some true  => .tt

/-- Kleene K₃ negation. -/
def k3Not : Bool3 → Bool3
  | .ff  => .tt
  | .unk => .unk
  | .tt  => .ff

/-- Kleene K₃ conjunction (`ff` dominates). -/
def k3And : Bool3 → Bool3 → Bool3
  | .ff,  _    => .ff
  | _,    .ff  => .ff
  | .tt,  .tt  => .tt
  | _,    _    => .unk

/-- Kleene K₃ disjunction (`tt` dominates). -/
def k3Or : Bool3 → Bool3 → Bool3
  | .tt,  _    => .tt
  | _,    .tt  => .tt
  | .ff,  .ff  => .ff
  | _,    _    => .unk

/-- SQL `WHERE` terminal 3→2 collapse into a `Mod_ℤ` indicator weight (`{0, 1}`). -/
def sqlSelect : Option Bool → Int
  | some true  => 1
  | some false => 0
  | none       => 0

/-- Composite lift `Bool³ → Option Bool → ℤ`. -/
def liftZ (b : Bool3) : Int :=
  sqlSelect (toOptionBool b)

/-- SQL WHERE-collapsed bind (models prematurely collapsing `Option Bool` through `WHERE`). -/
def bindWhereCollapse (m : Option Bool) (f : Bool → Option Bool) : Option Bool :=
  match sqlSelect m with
  | 1 => f true
  | _ => none

/-- Minimal Z-set representation in `Mod_ℤ`: list of `(key, signed weight)` entries. -/
abbrev ZSet1 := List (String × Int)

/-- Total `Mod_ℤ` weight of key `k` in `z`. -/
def zWeight (z : ZSet1) (k : String) : Int :=
  match z with
  | [] => 0
  | (k', w) :: rest => (if k' == k then w else 0) + zWeight rest k

-- ═══ Theorems (all pure Lean 4 core, zero sorry, zero custom axioms) ═══

/-- 1. Round-trip `Option Bool → Bool³ → Option Bool` is identity. -/
theorem toOptionBool_ofOptionBool (x : Option Bool) :
    toOptionBool (ofOptionBool x) = x := by
  cases x with
  | none => rfl
  | some b => cases b <;> rfl

/-- 2. Round-trip `Bool³ → Option Bool → Bool³` is identity. -/
theorem ofOptionBool_toOptionBool (b : Bool3) :
    ofOptionBool (toOptionBool b) = b := by
  cases b <;> rfl

/-- 3. `liftZ` collapses distinct `Bool3.ff` and `Bool3.unk` both to weight `0`. -/
theorem liftZ_collapses_false_and_unknown :
    liftZ Bool3.ff = 0 ∧ liftZ Bool3.unk = 0 ∧ liftZ Bool3.tt = 1 := by
  decide

/-- 4. SQL `WHERE` breaks negation functoriality on `NULL`:
    `WHERE p` and `WHERE NOT p` silently drop every `NULL` row (`0 ≠ 1`). -/
theorem sqlWhere_breaks_negation_functoriality :
    sqlSelect (Option.map not none) ≠ 1 - sqlSelect none := by
  decide

/-- 5. Premature 3→2 collapse breaks the strict monad left-identity law
    (`return false >>= f ≠ f false`), whereas `Option.bind` preserves it. -/
theorem sqlWhere_breaks_monad_left_identity :
    bindWhereCollapse (some false) (fun b => some (!b)) ≠ (fun b => some (!b)) false := by
  decide

/-- 6. Equal-and-opposite signed ticks cancel exactly to zero weight in `Mod_ℤ`. -/
theorem zWeight_cancel_ghost_tick (k : String) (w : Int) :
    zWeight [(k, w), (k, -w)] k = 0 := by
  simp [zWeight]
  omega

end Zeta.SqlNullZSetLift
