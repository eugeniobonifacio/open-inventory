# Releasing

How a version of Open Inventory is released. The project uses **git flow** with
[git-flow-next](https://github.com/gittower/git-flow-next), **Conventional Commits** and
**Semantic Versioning**.

## Branches and remotes

| Branch      | Purpose                                                             |
| ----------- | ------------------------------------------------------------------- |
| `main`      | Released versions only, each tagged `vX.Y.Z`.                       |
| `develop`   | Integration branch; GitHub's default branch; target of PRs.         |
| `feature/*` | One feature each, from `develop`, merged back with `--no-ff`.       |
| `release/*` | Release preparation, from `develop` into `main` (+ tag), then back. |
| `hotfix/*`  | Urgent fixes from `main`, merged into `main` and `develop`.         |

The maintainer's clone has two remotes and every publish goes to both:

- `local`: the maintainer's own server. git flow uses it (`git config gitflow.origin local`).
- `github`: https://github.com/eugeniobonifacio/open-inventory, where CI runs, images are
  published and releases are created.

## What the workflows do

| Event                        | Workflow     | Result                                                        |
| ---------------------------- | ------------ | ------------------------------------------------------------- |
| Push / PR on any flow branch | `ci.yml`     | lint, typecheck, tests, build, Docker build check             |
| Push to `develop`            | `docker.yml` | image `ghcr.io/eugeniobonifacio/open-inventory:edge`          |
| Tag `vX.Y.Z`                 | `docker.yml` | images `X.Y.Z`, `X.Y` and `latest` (linux/amd64, linux/arm64) |

The ghcr.io package is public: no manual step is needed after the first release.

## Releasing version X.Y.Z

Prerequisites: Node 26 (`nvm use`), pnpm 10, git-flow-next, `gh` authenticated
(`gh auth status`), and CI green on `develop`.

1. **Start the release** from an up-to-date `develop`:

   ```sh
   git switch develop && git pull
   git flow release start X.Y.Z
   ```

2. **Bump the version** in the four `package.json` files (root, `apps/server`, `apps/web`,
   `packages/shared`). The server reports it in `/api/health` and in _Settings_.

3. **Update `CHANGELOG.md`**: rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`, add a short
   summary line, add a new empty `## [Unreleased]` at the top if you like, and update the compare
   links at the bottom:

   ```
   [Unreleased]: https://github.com/eugeniobonifacio/open-inventory/compare/vX.Y.Z...develop
   [X.Y.Z]: https://github.com/eugeniobonifacio/open-inventory/compare/vPREVIOUS...vX.Y.Z
   ```

4. **Verify and commit**:

   ```sh
   pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm test && pnpm build
   git commit -am "chore(release): X.Y.Z"
   ```

5. **Finish** (merges into `main`, tags `vX.Y.Z`, merges `main` back into `develop`):

   ```sh
   git flow release finish X.Y.Z --no-push -m "Open Inventory X.Y.Z" \
     -M "chore(release): merge release X.Y.Z"
   ```

6. **Publish** to both remotes:

   ```sh
   for r in local github; do git push $r main develop && git push $r vX.Y.Z; done
   ```

7. **Watch the workflows** (`gh run list --limit 5`), then check that the images exist:
   `X.Y.Z`, `X.Y` and `latest` on ghcr.io, with `latest` pointing to the same digest as `X.Y.Z`.

8. **Create the GitHub release** with the changelog section as notes:

   ```sh
   gh release create vX.Y.Z --verify-tag --title "Open Inventory X.Y.Z" --notes-file notes.md --latest
   ```

   Make the notes from the `## [X.Y.Z]` section of the changelog. Turn relative links such as
   `docs/…` into absolute links on the tag
   (`https://github.com/eugeniobonifacio/open-inventory/blob/vX.Y.Z/docs/…`), and add the
   `docker pull ghcr.io/eugeniobonifacio/open-inventory:X.Y.Z` line.

## Hotfixes

For an urgent fix to the released version:

```sh
git flow hotfix start X.Y.Z+1      # e.g. 0.2.1
# fix, commit (fix: …), bump versions and CHANGELOG as in a release
git flow hotfix finish 0.2.1 --no-push -m "Open Inventory 0.2.1"
for r in local github; do git push $r main develop && git push $r v0.2.1; done
```

A documentation-only fix to `main` can be finished without a tag (`--notag`), as was done for
`hotfix/github-links`.

## Versioning

While the project is `0.x`, **minor** versions (`0.3.0`) add features and may change behaviour,
and **patch** versions (`0.2.1`) only fix bugs. Database migrations run automatically at startup
and must always work forward from any previous release. Never edit a migration that has already
been released: add a new one.
