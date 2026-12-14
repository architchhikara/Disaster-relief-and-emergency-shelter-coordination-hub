# Contributing & Google Engineering Guidelines

HavenGrid follows **Google Engineering Practices** for code style, changelist (CL) design, code review, accessibility, and documentation hygiene.

---

## 1. Style Guides by Language

| Stack | Standard | Mandatory Rules in This Repo |
| :--- | :--- | :--- |
| **TypeScript / Angular** | [Google TypeScript Style Guide](https://google.github.io/styleguide/tsguide.html) + Angular 21 Best Practices | `strict: true`, zoneless signals (`signal`, `computed`, `input`, `output`), `ChangeDetectionStrategy.OnPush`, Reactive Forms only (no `ngModel`), `readonly` fields, no `any`, explicit return types on service methods. |
| **Python** | [Google Python Style Guide](https://google.github.io/styleguide/pyguide.html) | 2-space indentation, `from __future__ import annotations`, full type annotations, Google-style docstrings (`Args:`, `Returns:`, `Raises:`), parameterized SQL queries only. |
| **PostgreSQL / SQL** | Cloud SQL ACID & Safety Standards | Enforce data invariants via `CHECK` constraints, always lock rows via `SELECT ... FOR UPDATE` for capacity mutations, require idempotency keys on non-idempotent writes. |
| **Terraform / IaC** | Google Cloud Terraform Best Practices | Parameterize project/region/sizing via `variables.tf`, enable `deletion_protection` on stateful Cloud SQL resources, enforce least-privilege IAM service accounts, manage state via Infrastructure Manager. |

---

## 2. Google Material Design 3 & Accessibility Standards

All UI changes in `src/app/` must preserve:

1. **Material 3 Tonal Hierarchy**: Use `#f8fafd` canvas, `#eef3f8` tonal surface containers, `#ffffff` cards with `1px solid #dadce0` outlines, and `#1a73e8` Google Blue primary actions (`#d3e3fd` / `#041e49` for active navigation states).
2. **WCAG 2.1 AA Accessibility**:
   - Minimum `4.5:1` text contrast (`#1f1f1f` primary, `#444746` secondary).
   - Visible `2px solid #1a73e8` keyboard focus rings (`focus-visible`).
   - Explicit `<label for="...">` associations on all form inputs and semantic `<button type="button">` elements (never clickable `<div>` elements).
   - **No Color-Only State Signaling**: Always pair semantic colors (`#137333`, `#b06000`, `#c5221f`) with clear text labels and Material Icons.
3. **Resident & Responder Focus**: Keep internal cloud infrastructure details (Terraform, VPCs, SQL internals) out of end-user UI views; document engineering internals in `docs/`.
4. **UNICEF / G20 DRR Child-Centered Compliance**: Any changes to shelter intake, SOS triage, or supply schemas must preserve child protection escalation and avoid exposing personally identifiable minor data in public views.

---

## 3. Small CLs & Code Review Process (Google `eng-practices`)

### Writing Good CLs

- **Keep CLs Small and Focused**: One logical change per CL (typically < 300 lines changed). Separate refactoring from behavior changes.
- **Clear CL Descriptions**:
  - First line: Imperative summary (< 72 chars) stating *what* changed.
  - Body: *Why* the change is needed, link to the relevant section of `docs/DESIGN_DOC.md`, and how it was tested.
- **Docs Live With Code**: If a CL changes API contracts, schema invariants, or Terraform topology, update `docs/DESIGN_DOC.md`, `docs/ARCHITECTURE.md`, or `docs/RUNBOOK.md` in the **same CL**.

### Code Reviewer Checklist

Reviewers evaluate every CL for:

- [ ] **Design**: Does the change fit the architecture and preserve ACID & static-offload boundaries?
- [ ] **Functionality**: Are edge cases (capacity = 0, negative release, unaccompanied minor, offline mode) handled safely?
- [ ] **Complexity**: Can any logic be simplified or expressed as a pure `computed()` signal?
- [ ] **Tests & Verification**: Do `npm run lint`, `npm run build`, and `npm test` pass cleanly with zero warnings?
- [ ] **Accessibility & Low Bandwidth**: Are keyboard focus, ARIA labels, and compact payload budgets preserved?
- [ ] **Security & Child Protection**: Are inputs validated, webhook signatures verified, and child data minimized?

---

## 4. Pre-Submit Verification Commands

Run all three checks locally before requesting review:

```bash
npm run lint
npm run build
npm test
```

For Terraform changes:

```bash
terraform -chdir=infra/terraform fmt -check
terraform -chdir=infra/terraform validate
```
