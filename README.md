# SA_site: Master Roadmap Tracker (APO 3215 Software Architecture)

Team project for the Software Architecture course. Team: Nurbek Yerbulekov, Askar Alimkulov.

Master Roadmap Tracker is a gamified learning tracker that we are designing: skill trees, course modules, Elo rating and levels, a shared activity heatmap, a 24h calendar and a leaderboard.

## Assignment 1: Quality Attributes

| Part | File |
|---|---|
| Report for Moodle (PDF) | [docs/assignment1/Assignment1_Quality_Attributes.pdf](docs/assignment1/Assignment1_Quality_Attributes.pdf) |
| Report source (Tasks 1–3) | [docs/assignment1/report.md](docs/assignment1/report.md) |
| C4 Container diagram | [c4-container.puml](docs/assignment1/c4-container.puml), [PNG](docs/assignment1/c4-container.png), [SVG](docs/assignment1/c4-container.svg) |

Roles: Nurbek Yerbulekov: performance, scalability, maintainability (AD1–AD3, AD10, AD11) and the diagram. Askar Alimkulov: security, availability, reliability (AD4–AD9).

### Rebuild

```sh
cd docs/assignment1
java -jar plantuml.jar -tsvg c4-container.puml            # needs Graphviz
pandoc report.md -s --embed-resources --css pdf-style.css -o report.html
google-chrome --headless --no-pdf-header-footer --print-to-pdf=Assignment1_Quality_Attributes.pdf report.html
```
