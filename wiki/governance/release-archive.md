---
type: Guide
title: Natural-JS 2.0.0 source archive
description: Locate the archived examples, tools and private migration records cited by the Natural-JS 2.0.0 wiki.
tags: [project, evidence, migration]
sources:
  - id: snapshot
    resource: https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703
    title: Public source snapshot containing the example server, fixtures and consumer tools
  - id: records
    resource: ni:///sha-256;HAGTgV_UZG_oTVkY6WzPK0ah-JW7m5hnORQGooOor30
    title: v2-migration-docs.tar.gz retained by the maintainer
  - id: release
    resource: ni:///sha-256;GqBd-DNUjIJAJ9yvPJJ5kuNly3ojMnQ4Hr0nVV7vtMs
    title: release-verification.json retained by the maintainer
generated: { by: codex/gpt-6, at: 2026-12-05T10:33:35Z }
---

The [public source snapshot](https://github.com/bbalganjjm/natural_js/tree/7a3be74487a53a98124739790d4d8ab395c62703) contains the Vite examples and the original browser and installed-consumer tools. To run those examples, use a checkout of commit `7a3be74487a53a98124739790d4d8ab395c62703`, install its dependencies with `npm ci`, then run `npm run build` and `npm run example`.[^snapshot]

# Archived release

The maintainer retains these files separately from Git and npm. A SHA-256 identifies the exact bytes. A reader with the file can verify the digest locally.[^records][^release]

| File | SHA-256 |
|---|---|
| `bbalganjjm-natural_js-2.0.0.tgz` | `ed587fe9c8943b0e4c742997f9edc2994d525e1d5cba511fd144b45777ae3d34` |
| `release-verification.json` | `1aa05df833548c824027dcaf3c927992e365cb7a233274381ebd27555eefb4cb` |
| `v2-migration-docs.tar.gz` | `1c0193815fd4646fe84d5918e96ccf2b46a1f895bb9b9867391406a283a8af7d` |

# Migration records

Each entry identifies a member of `v2-migration-docs.tar.gz` and its SHA-256. Wiki source entries use the same digest as a `ni:///sha-256;…` content identifier and record the original member path. The maintainer can supply the original file. Readers can compare its digest with the entry below.[^records]

## current

`docs/implementation/current.md` · SHA-256 `82b5963142154d3b1fd4203a28d1f503b9cfb4f0e3c2ca1168bb458fcc69eee1`

## m1099-grid-reconciliation

`docs/implementation/evidence/m1099-grid-reconciliation.json` · SHA-256 `897df4be6f0ee0b2062674b151fcc74b4a651b6c71f10d7473879e334ba5236e`

## m519-worker-calibration

`docs/implementation/evidence/m519-worker-calibration.json` · SHA-256 `7a9d6222b7805243bb5ba96e0cc21b39e603baf4bb082836f97aba123ebc7827`

## m75-runtime-receipt

`docs/implementation/evidence/m75-runtime-receipt.json` · SHA-256 `26a51d73538ee83846f38b24138fb7b0fcd1a71b6e8672c515a542b41f91a361`

## m83-final-reconciliation-v2

`docs/implementation/evidence/m83-final-reconciliation-v2.json` · SHA-256 `e8ebb748223eafa7536431b6ce09c7c4ca5b9d78c8bbafbb332ca0b83410df6f`

## feature-parity-plan

`docs/implementation/feature-parity-plan.md` · SHA-256 `d33d3deb55ce1cd65c695d67224efc0e17ba6a0846a6bab0507c5f0a118c725b`

## feature-parity

`docs/implementation/feature-parity.md` · SHA-256 `b5cac6634ec2b9ecccfea66361a432598de96bd5acaaf8d827c8ad9ed20e788a`

## m1-contract

`docs/implementation/m1-contract.md` · SHA-256 `22e75561445fcb048120748b7cbd03dd2419aeb287aa39b3c3bb5c44ad8ad7e5`

## m10-acceptance-plan

`docs/implementation/m10-acceptance-plan.md` · SHA-256 `99a66627f5dbdbd9b1417c5c494aa719a1e73c8828c0e0d83c0cbcb2d2f468c8`

## m10-columns-plan

`docs/implementation/m10-columns-plan.md` · SHA-256 `2a7cd3772b3fbe61afb332a22b07861b4726a7c926b65a48d600426a1061229a`

## m10-detail-plan

`docs/implementation/m10-detail-plan.md` · SHA-256 `e7120d42d629820538d2754994a41c161b90b17efc80d9a81a38ab654440b877`

## m10-interactions-plan

`docs/implementation/m10-interactions-plan.md` · SHA-256 `6fb5035aa7e2ad512a474026d4f807c1fb56488e1f074b259ae1ffc8881a9c22`

## m10-lifecycle-plan

`docs/implementation/m10-lifecycle-plan.md` · SHA-256 `00edd330925ef9dd0499c4ec045f5d6c557ff438efa7f5b77dbaa83068931025`

## m10-parity-plan

`docs/implementation/m10-parity-plan.md` · SHA-256 `6b170454d34e4b4af6cd038c9439c5538e39c7d428eca18dfc0d70a82220f06a`

## m10-plan

`docs/implementation/m10-plan.md` · SHA-256 `0eb5a841792aede3d895d2772589b76ad9dd1b9c971830f92e35547bbe1228a3`

## m10-progressive-plan

`docs/implementation/m10-progressive-plan.md` · SHA-256 `8ed889ad2c89116f4f96f3a035ba51ee8547b4635fba8d275a45e87ba83ec2c2`

## m12-plan

`docs/implementation/m12-plan.md` · SHA-256 `d49dfef5b831c3434a784dcf4b1df460635242991efb788c6876d6a53336d42f`

## m13-independent-review

`docs/implementation/m13-independent-review.md` · SHA-256 `0a126b8b32ad6a122a97bfaf7ebc8b8b6fd37858a57e896505068cfd0bdb5887`

## m13-remediation

`docs/implementation/m13-remediation.md` · SHA-256 `8328b38c1c347cce83743b3cc15f9f47cde817ab4b8f4fab30576651479068f9`

## m13-review-plan

`docs/implementation/m13-review-plan.md` · SHA-256 `f1c119345e774b16975a716876c86229789f98a1c503e09b17b4e603d676784a`

## m4-plan

`docs/implementation/m4-plan.md` · SHA-256 `bff14f588446eea7ffbc0b60f70c5563167fd2d7f402722eb445e18a4e6b902d`

## m6-plan

`docs/implementation/m6-plan.md` · SHA-256 `acef37590e986fc202d8c626e2094642701a0cb31b30dfcf6fdebcc230db50e0`

## m7-plan

`docs/implementation/m7-plan.md` · SHA-256 `1d48968365af0048a319133ad708c0fa140af6dc020614db118208ffd390275e`

## m8-plan

`docs/implementation/m8-plan.md` · SHA-256 `e6780f588b7db73d561bf21a3c1943e246a0e2447cdd9e3f0f31f1f431a3643e`

## omission-decision

`docs/implementation/omission-decision.md` · SHA-256 `86fee955debdb70a37186868b5a01196d4f3fbb89390c87bd91c03ac8354fbd1`

## remaining-work-plan

`docs/implementation/remaining-work-plan.md` · SHA-256 `f75515c4bbccc21261897a080e554ac68b2e468c6eaca05c15fea16bbe52533d`

[^snapshot]: Natural-JS Git source snapshot
[^records]: Private 2.0.0 migration archive identified by its SHA-256
[^release]: Private 2.0.0 release verification identified by its SHA-256
