# Check an individual workflow

Open **Connect → Advanced · Check all workflows** after checking this computer. Search by part of a workflow name, such as “z image”, or choose a filter. **Review setup** opens the existing plan for just that workflow. The list is private to the installation owner. A change to installed files takes effect after **Check again**.

- **Setup checks passed** means the current probe saw the expected dependencies. A missing answer from a partial probe keeps the workflow under **Needs attention**. Some nodes fetch weights the first time they run.
- **Queue accepted** means the recorded validation covers the current graph. A missing, rejected or outdated record receives no acceptance label.
- An actual completed result is a separate check. Keep the output and the job history together.

For a local file and port report, run `node scripts/comfy/inspect-workflows.mjs --history` from the repository with ComfyUI on the usual loopback port. Open `coverage/workflows/index.html`. Set `FUOBE_DATA_DIR` to the installation being inspected if it uses a custom data location. The report includes optional workflows for hardware and extensions you may not own. Review a workflow’s terms, memory, file sizes and dependencies before installing anything.

## Verification

The 286 graph structures passed the checks. The acceptance records cover 198 current versions. Another 54 refer to older graph files, 17 record rejection and 17 have no record. The static library lacks port definitions for 78 node types. The live report checks those against installed extensions where possible. An extension or model absent on this computer stays visible as unavailable.

The owner check at 390 and 1440 px records every workflow in the catalog, verifies that the status filters partition it, tests a failed search and opens the actual Z-Image setup plan. It blocks job submissions and installations. Use `node scripts/check-workflow-list.mjs --run PORT` with an isolated local studio, then `node scripts/check-workflow-list.mjs` to verify the saved results.

The implementation uses the existing Fuobe workflow checks and setup plans, including hardware compatibility and file variants. A general table package would still require these checks and a separate implementation of the setup action. The compact search uses native controls and the existing React list.
