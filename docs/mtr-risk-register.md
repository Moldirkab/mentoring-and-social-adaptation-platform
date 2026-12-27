# Risk register: Midterm Review (MTR)

**Project:** Guiding Star  
**Status date:** 27 December 2026, end of week 3  
**Previous version:** [PA2 risk register](pa2-evaluation-plan-and-risks.md)

Score = probability × impact, both from 1 to 5. For cost we use 20% for probability 2, 40% for probability 3 and 60% for
probability 4, and 2,500 KZT per hour (team assumptions). The cost does not cover harm to people.

| ID  | Risk                                         | PA2 | Now, P × I | Cost, h / KZT | Expected KZT | Owner  | Trigger                            | What changed and the response                                                                                                                            |
| --- | -------------------------------------------- | --- | ---------- | ------------- | ------------ | ------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | No suitable real data for matching           | 20  | 4×5=20     | 10 / 25,000   | 15,000       | Moldir | No dataset by 17 Jan               | No change. Prepare synthetic data and state the limitation                                                                                               |
| R6  | Scope is larger than the time                | 16  | 4×4=16     | 30 / 75,000   | 45,000       | Moldir | Reserve below 17 h; 10 Jan missed  | The reserve grew from 51 to 90 h, but matching and chat are still ahead. If late: no WebSocket, then cut alerts                                          |
| R9  | A team member falls behind                   | 12  | **4×4=16** | 30 / 75,000   | 45,000       | Anel   | A task is 1 week late              | **Raised.** The trigger happened: MSAP-15 and MSAP-19 were closed a week or more late, and local work was not visible. Push and check tasks twice a week |
| R3  | Data of minors is exposed                    | 15  | 3×5=15     | 30 / 75,000   | 30,000       | Assem  | An access test fails               | No change. Access tests pass and are now part of CI. Use only synthetic data                                                                             |
| R8  | User needs are not validated enough          | 12  | 4×3=12     | 8 / 20,000    | 12,000       | Anel   | Only 3 interviews by 24 Jan        | No change. Ask one coordinator                                                                                                                           |
| R11 | Late changes from the supervisor             | 12  | 3×4=12     | 10 / 25,000   | 10,000       | Moldir | No feedback by 10 Jan              | No change. Ask for feedback in week 4                                                                                                                    |
| R13 | Alerts miss a risk or give many false alarms | 12  | 3×4=12     | 12 / 30,000   | 12,000       | Moldir | Recall below 80%                   | No change. The work starts in week 9. Human review; the report button always works                                                                       |
| R7  | Hosting costs more (financial)               | 9   | 3×3=9      | - / 30,000    | 12,000       | Assem  | Server needs more than 4 GB memory | No change. Test the server size before week 8; pay monthly                                                                                               |
| R12 | Chat with refresh is too slow                | 9   | 3×3=9      | 12 / 30,000   | 12,000       | Moldir | More than 2 s on 31 Jan (NFR-12)   | No change. Fallback: WebSocket from the reserve (6 h)                                                                                                    |
| R4  | Late frontend and backend integration        | 12  | **2×4=8**  | 20 / 50,000   | 10,000       | Assem  | A page has no API for 1 week       | **Lowered.** The web client already works with the service. Keep agreeing the API first                                                                  |

**Total expected cost: 203,000 KZT** (198,000 KZT in PA2). The expected extra work is about 76 hours, and the reserve is
90 hours.

## What changed since PA2

- **R9 raised from 12 to 16.** Some tasks were closed a week or more late, and local work was not visible to the team.
- **R4 lowered from 12 to 8.** The pages for registration, approval, invitations and passwords already work with the service.
- The other scores did not change.

R2, R5 and R10 stay in the [main project register](project-management-and-risks.md).
