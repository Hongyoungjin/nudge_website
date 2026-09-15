# Codex Guide — Physical AI Research Project Website

## Goal

Build a visually distinctive, publication-quality project website for a Physical AI / robotics research paper.

This is **not** a generic startup landing page, SaaS dashboard, or portfolio template.  
The target aesthetic is closer to top-tier research project pages from CVPR, ICCV, NeurIPS, CoRL, RSS, ICRA, and modern Physical AI / VLA papers.

The site should communicate the research story clearly and feel polished, restrained, technical, modern, and memorable.

---

## Primary Design Objective

Optimize for:

1. **Research clarity**
2. **Strong visual hierarchy**
3. **High-quality typography**
4. **Excellent treatment of videos, figures, and experimental results**
5. **Generous but intentional whitespace**
6. **Fast loading and responsive behavior**
7. **A distinctive visual identity without visual gimmicks**

The website should look as though it was intentionally designed by a strong research + visual design team.

---

## Required Skills

When available, actively use:

- `frontend-design`
- `ui-ux-pro-max`
- `img-to-frontend` for visual concept exploration when appropriate

Do not merely mention these skills. Apply their design rules during implementation and review.

---

# Design Direction

Use the following general direction:

> **Refined editorial scientific minimalism**

Combine:

- editorial typography
- modern research visualization
- restrained technical aesthetics
- precise alignment
- large media
- subtle animation
- high information density only where useful

Avoid excessive decoration.

The website should feel sophisticated rather than flashy.

---

# Anti-Patterns — Do NOT Do These

Avoid the stereotypical AI-generated landing-page aesthetic.

In particular, do **not** default to:

- purple or blue neon gradients
- giant gradient text
- glowing buttons
- glassmorphism everywhere
- excessive rounded cards
- every section inside a card
- generic SaaS feature grids
- generic three-column icon sections
- random blobs
- unnecessary shadows
- excessive pills and badges
- fake dashboards
- abstract AI imagery
- oversized empty hero sections
- unnecessary parallax
- gratuitous animated particles
- unnecessary cursor effects

Avoid making every object rounded.

Do not turn a scientific project page into a commercial product landing page.

---

# Reference Style

Take inspiration from high-quality research project pages from areas such as:

- Physical AI
- Vision-Language-Action models
- robot manipulation
- computer vision
- generative robotics
- embodied AI

When references are supplied, analyze them for:

- typography
- max content width
- hero composition
- media scale
- spacing rhythm
- figure treatment
- captions
- experiment grids
- section transitions
- button styling
- citation presentation

Extract the design principles rather than copying any specific website.

---

# Suggested Page Structure

Use the actual paper content to decide the final structure rather than blindly following this template.

A strong default is:

## 1. Hero

Include:

- paper title
- concise one-line contribution statement
- authors
- affiliations if appropriate
- Paper / arXiv button
- Code button
- optional Dataset button
- optional Project button
- optional Video button

Below the title, prioritize one strong visual element:

- hero robot video
- hero teaser figure
- interactive comparison
- high-quality method animation

The media should be visually dominant.

Avoid a generic stock-style hero image.

---

## 2. Core Contribution / Teaser

Explain the central idea very quickly.

Prefer one of:

- large teaser figure
- problem → insight → method visual sequence
- failure vs. proposed method comparison
- before / after execution comparison

The reader should understand the paper's central contribution within approximately 10–20 seconds.

---

## 3. Abstract

Use the actual paper abstract.

Do not present the abstract as a generic floating card unless that treatment genuinely improves the design.

Keep line length comfortable for reading.

---

## 4. Method Overview

This is one of the most important sections.

Use:

- the paper's pipeline overview
- architecture figure
- interactive or animated explanation when useful

The website should make the method easier to understand than the PDF.

Consider breaking the method into a small number of visually clear steps.

For example:

1. observation
2. policy inference
3. nominal action
4. proposed correction / adaptation module
5. robot execution

Do not oversimplify technical content merely for aesthetics.

---

## 5. Experimental Results

Prioritize visual evidence.

Use:

- robot rollout videos
- side-by-side baseline comparisons
- success/failure videos
- quantitative plots
- ablations
- robustness experiments
- qualitative examples

Video grids should be clean and aligned.

For robotics work, videos are often more important than decorative UI.

Make playback behavior sensible:

- muted autoplay only when appropriate
- loop short clips
- lazy-load offscreen videos
- provide controls when needed

---

## 6. Key Findings

Highlight only important conclusions.

Examples:

- performance improvement
- robustness
- generalization
- reduced failure
- improved precision

Use actual quantitative evidence.

Avoid marketing-style claims without numbers.

---

## 7. BibTeX

Provide a clean, copyable BibTeX block.

Include a copy button.

Use monospace typography with good contrast.

---

## 8. Footer

Keep minimal.

Possible links:

- Paper
- Code
- Authors
- Lab
- Institution

---

# Typography

Typography is a major part of the design.

Use at most approximately 2 primary type families.

Preferred direction:

- refined sans-serif for UI/body
- optional serif/editorial typeface for selected headings

Avoid arbitrary font mixing.

The title should feel like a research publication title, not a startup slogan.

Maintain:

- clear hierarchy
- comfortable line height
- sensible maximum paragraph width
- precise baseline alignment

Do not make all headings enormous.

---

# Layout

Favor a strong grid.

Recommended principles:

- centered content system
- consistent section widths
- intentional full-width media breakouts
- approximately 1100–1400 px max width depending on content
- readable text columns narrower than figure/video columns
- consistent vertical rhythm

Large research figures may extend beyond the text column.

Use whitespace intentionally.

Whitespace should improve hierarchy, not create empty dead zones.

---

# Color

Use a restrained palette.

Good default:

- neutral background
- near-black primary text
- muted secondary text
- one identifiable accent color
- optional secondary technical color for figures

The site may use colors from the paper figures to create visual continuity.

Do not introduce arbitrary branding colors that conflict with the paper.

Ensure accessible contrast.

---

# Images and Figures

Research figures must be first-class visual elements.

Requirements:

- preserve aspect ratios
- never crop important scientific content accidentally
- support high-resolution assets
- prefer SVG/PDF-derived raster exports when possible
- use consistent captions
- make figures responsive
- allow large figures enough width

If figure labels become unreadable on mobile, use an alternate mobile layout or tap-to-expand behavior.

---

# Video Presentation

Because this is a robotics / Physical AI project, video quality strongly affects the page.

Use consistent:

- aspect ratio
- border treatment
- caption placement
- spacing

Avoid putting every video inside a heavy card.

Use side-by-side comparison layouts when scientifically meaningful.

Example:

Baseline | Ours

or

Nominal execution | Proposed execution

Synchronize videos where technically reasonable if direct comparison benefits from it.

---

# Motion and Interaction

Use motion sparingly and purposefully.

Good uses:

- subtle reveal
- figure transition
- video comparison
- method-step highlighting
- smooth anchor navigation
- lightweight hover feedback

Bad uses:

- constant floating motion
- decorative particle systems
- excessive scroll animation
- dramatic page transitions
- animation that delays access to content

Respect `prefers-reduced-motion`.

---

# Responsive Design

The website must work well on:

- large desktop monitors
- laptop screens
- tablets
- phones

Do not simply scale the desktop version down.

On smaller screens:

- stack comparison layouts intelligently
- keep text readable
- prevent horizontal overflow
- preserve figure legibility
- resize videos proportionally
- maintain reasonable margins

Test common widths.

---

# Technical Implementation

Prefer a static-site architecture suitable for GitHub Pages.

Good options:

### Simple project

- HTML
- CSS
- JavaScript

### Component-based project

- Vite
- React
- TypeScript
- CSS / Tailwind if justified

Do not introduce Next.js or server-side infrastructure unless it provides a real benefit.

The website should remain easy for researchers to maintain.

---

# GitHub Pages

Ensure the build is compatible with GitHub Pages.

Handle correctly:

- repository base path
- relative asset paths
- SPA routing if used
- static assets
- GitHub Actions deployment if necessary

If using Vite, configure the correct `base` path for the repository.

The final site must work when served from:

`https://<username>.github.io/<repository>/`

unless the repository is a root GitHub Pages repository.

---

# Performance

Treat performance as part of design quality.

Optimize:

- videos
- hero media
- images
- fonts
- JavaScript bundle size

Use:

- lazy loading
- poster frames
- modern image formats where appropriate
- compressed web video
- minimal dependency footprint

Do not preload every experiment video.

---

# Accessibility

Implement:

- semantic HTML
- appropriate alt text
- keyboard-accessible controls
- visible focus states
- accessible contrast
- reduced-motion support

Scientific figures should have meaningful alt descriptions when possible.

---

# Content Fidelity

Do not invent technical claims.

Read the actual paper/project files before writing scientific descriptions.

Use terminology consistent with the paper.

If the paper calls a component by a particular name, preserve that name.

Do not rewrite research contributions into exaggerated marketing language.

---

# Workflow

Follow this workflow.

## Phase 1 — Understand the Research

Before designing:

1. inspect the repository
2. identify the paper PDF / LaTeX
3. inspect existing figures
4. inspect videos and result assets
5. understand the core contribution
6. identify the strongest visual evidence

Summarize the research story internally before coding.

---

## Phase 2 — Establish Visual Direction

Before implementing the whole page:

1. define the visual direction
2. define typography
3. define palette
4. define page width/grid
5. define media treatment
6. define spacing system

If `img-to-frontend` is available and visual exploration is useful, use it to propose genuinely distinct visual directions.

Do not generate four trivial color variants.

---

## Phase 3 — Build the Hero First

Implement the hero and first major visual section.

Evaluate whether the page already feels distinctive and appropriate for a top-tier research project.

Do not build the entire site on top of a weak design direction.

---

## Phase 4 — Implement the Research Story

Build sections according to scientific importance.

Prioritize:

1. contribution
2. method
3. evidence
4. reproducibility/resources

over decorative sections.

---

## Phase 5 — Visual Audit

Use `ui-ux-pro-max` and `frontend-design` to review the finished site.

Inspect specifically:

- spacing consistency
- typography hierarchy
- visual rhythm
- alignment
- media scale
- responsive behavior
- visual clutter
- unnecessary cards
- color consistency
- interaction quality

Remove elements that do not serve the research story.

---

## Phase 6 — Browser-Based QA

Run the site locally.

Inspect screenshots at multiple viewport sizes.

Do not consider the site finished merely because it compiles.

Check:

- desktop
- laptop
- tablet
- mobile

Look for:

- awkward whitespace
- text wrapping
- oversized titles
- figure overflow
- tiny labels
- broken video sizing
- misaligned columns
- inconsistent spacing

Iterate until visually polished.

---

# Design Review Questions

Before considering the website complete, answer these questions:

1. Does the first screen immediately communicate what the paper does?
2. Is the primary research visual more prominent than UI chrome?
3. Does the site look like a research project rather than a SaaS product?
4. Is there a coherent visual identity?
5. Can a researcher quickly find Paper, Code, and BibTeX?
6. Are method figures readable?
7. Are robotics videos easy to compare?
8. Does the website remain attractive without animation?
9. Does the mobile layout preserve scientific meaning?
10. Are there any generic AI-design clichés that can be removed?

If the answer to any important question is no, revise the design.

---

# Final Standard

The final page should feel appropriate to accompany a strong paper at:

- CVPR
- ICCV
- ECCV
- NeurIPS
- CoRL
- RSS
- ICRA

Aim for a project page that researchers would bookmark not only for its content but also because the presentation is exceptionally clear and polished.

The design should support the science.

**Do not sacrifice technical clarity for decoration.**
