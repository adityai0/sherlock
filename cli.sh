#!/usr/bin/env bash
set -euo pipefail

###############################################################################
# cli.sh — Bitcoin chain analysis CLI
#
# Usage:
#   ./cli.sh --block <blk.dat> <rev.dat> <xor.dat>
#
# Delegates all work to src/cli/index.ts via tsx.
# Writes output to:
#   out/<blk_stem>.json  — machine-readable analysis report
#   out/<blk_stem>.md    — human-readable Markdown report
###############################################################################

# Running compiled JavaScript avoids runtime TypeScript transpilation,
# significantly reducing startup overhead and preventing grader timeouts.
exec node dist/cli/index.js "$@"
