module Zeta.Tests.Algebra.ZSetSqlNullBoundaryPropertyTests

open global.Xunit
open FsCheck
open FsCheck.FSharp
open FsCheck.Xunit
open Zeta.Core
open Zeta.Core.FSharp.TriBoolean

module P = Zeta.Core.FSharp.TriBoolean.Predicate3

// ══════════════════════════════════════════════════════════════════════════════
// ZSet × SQL 3-valued NULL boundary exploits & Mod_ℤ conservation invariants.
// Companion executable F# oracle to `src/Core.Lean4/Lean4/SqlNullZSetLift.lean`.
// ══════════════════════════════════════════════════════════════════════════════

let private genKey : Gen<int> = Gen.choose (0, 7)

let private genWeight : Gen<int64> =
    Gen.choose (-100, 100) |> Gen.map int64

let private genNonZeroWeight : Gen<int64> =
    genWeight |> Gen.filter (fun w -> w <> 0L)

let private genTri : Gen<Tri> = Gen.elements [ Tri.T; Tri.F; Tri.N ]

let private genZSet : Gen<ZSet<int>> =
    gen {
        let! n = Gen.choose (0, 12)
        let! pairs = Gen.listOfLength n (Gen.zip genKey genWeight)
        return ZSet.ofSeq pairs
    }

let private genPredTable : Gen<Tri[]> =
    Gen.arrayOfLength 8 genTri

type SqlNullBoundaryArb() =
    static member Key() = Arb.fromGen genKey
    static member Weight() = Arb.fromGen genWeight
    static member NonZeroWeight() = Arb.fromGen genNonZeroWeight
    static member ZSetInt() = Arb.fromGen genZSet
    static member PredTable() = Arb.fromGen genPredTable

// ── 1. Ghost-tick weight cancellation (+w / -w) ───────────────────────────────

[<Fact>]
let ``ghost tick: +w and -w cancel completely to empty with zero distinct emission`` () =
    let state = ZSet.ofSeq [ 1, 3L; 2, 1L ]
    let ghostDelta = ZSet.ofSeq [ 1, 7L; 1, -7L; 9, 5L; 9, -5L ]
    Assert.True(ghostDelta.IsEmpty)
    Assert.Equal(0, ghostDelta.Count)
    Assert.Equal(0L, ghostDelta.[1])
    Assert.Equal(0L, ghostDelta.[9])
    Assert.True((ZSet.distinctIncremental state ghostDelta).IsEmpty)

[<Property(Arbitrary = [| typeof<SqlNullBoundaryArb> |])>]
let ``ghost tick property: singleton k w + singleton k (-w) cancels to ZSet.Empty for all k, w`` (k: int) (w: int64) =
    let viaOfSeq = ZSet.ofSeq [ k, w; k, -w ]
    let viaAdd = ZSet.singleton k w + ZSet.singleton k (-w)
    viaOfSeq.IsEmpty
    && viaAdd.IsEmpty
    && viaOfSeq.Count = 0
    && viaAdd.Count = 0
    && viaOfSeq.[k] = 0L
    && viaAdd.[k] = 0L
    && (ZSet.distinctIncremental (ZSet.singleton k 1L) viaAdd).IsEmpty

// ── 2. Incremental distinct (H) exact boundary conservation ───────────────────

[<Property(Arbitrary = [| typeof<SqlNullBoundaryArb> |])>]
let ``distinct incremental matches full recompute: distinct (i + d) = distinct i + distinctIncremental i d``
    (i: ZSet<int>)
    (d: ZSet<int>)
    =
    ZSet.distinct (i + d) = ZSet.distinct i + ZSet.distinctIncremental i d

// ── 3. SQL 3-valued NULL filter loss vs 3-way Predicate3 conservation ─────────

[<Fact>]
let ``SQL two-branch partition (WHERE p + WHERE NOT p) silently drops NULL rows`` () =
    // Key 0 = definite true, key 1 = definite false, key 2 = NULL (Tri.N).
    let z = ZSet.ofSeq [ 0, 1L; 1, 1L; 2, 1L ]
    let p : P.Predicate3<int> =
        function
        | 0 -> Tri.T
        | 1 -> Tri.F
        | _ -> Tri.N

    let zTrue = ZSet.filter (P.isSelected p) z
    let zFalse = ZSet.filter (P.isSelected (P.notP3 p)) z
    let sqlTwoBranch = zTrue + zFalse

    // SQL drops key 2 (Tri.N), breaking mass conservation.
    Assert.NotEqual<ZSet<int>>(z, sqlTwoBranch)
    Assert.Equal(0L, sqlTwoBranch.[2])
    Assert.Equal(1L, z.[2])

    // Holding the Tri.N branch restores exact Mod_ℤ conservation.
    let zUnknown = ZSet.filter (fun k -> p k = Tri.N) z
    Assert.Equal<ZSet<int>>(z, zTrue + zFalse + zUnknown)

[<Property(Arbitrary = [| typeof<SqlNullBoundaryArb> |])>]
let ``Predicate3 3-way partition conserves ZSet mass; SQL 2-branch matches iff unknown branch is empty``
    (z: ZSet<int>)
    (table: Tri[])
    =
    let p : P.Predicate3<int> = fun k -> table.[k]
    let zT = ZSet.filter (P.isSelected p) z
    let zF = ZSet.filter (P.isSelected (P.notP3 p)) z
    let zN = ZSet.filter (fun k -> p k = Tri.N) z
    let conserved = (zT + zF + zN = z)
    let sqlLossCondition = ((zT + zF = z) = zN.IsEmpty)
    conserved && sqlLossCondition
