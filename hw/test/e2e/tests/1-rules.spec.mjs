import { tc } from '../lib/fixture.mjs';
// Expected values are typed from the assignment (§5, §9) and TEST-PLAN, not computed by the web.
const TABLE = `
TC-R1-1 p5_nh0_nm0_nv0.jpg 5,0,0,0 OK
TC-R1-2 p5_nh1_nm0_nv0.jpg 5,1,0,0 ALERT
TC-R1-3 p5_nh2_nm0_nv0.jpg 5,2,0,0 ALERT
TC-R2-1 p5_nh0_nm0_nv0.jpg 5,0,0,0 OK
TC-R2-2 p5_nh0_nm1_nv0.jpg 5,0,1,0 WARN
TC-R2-3 p5_nh0_nm2_nv0.jpg 5,0,2,0 ALERT
TC-R2-4 p5_nh0_nm3_nv0.jpg 5,0,3,0 ALERT
TC-R3-1 p4_nh0_nm0_nv1.jpg 4,0,0,1 WARN
TC-R3-2 p4_nh0_nm0_nv2.jpg 4,0,0,2 WARN
TC-R3-3 p4_nh0_nm0_nv3.jpg 4,0,0,3 ALERT
TC-R4-1 p0_nh0_nm0_nv0.jpg 0,0,0,0 INVALID
TC-R4-2 p1_nh0_nm0_nv0.jpg 1,0,0,0 OK
TC-R4-3 p2_nh0_nm0_nv0.jpg 2,0,0,0 OK
TC-R4-4 p15_nh0_nm0_nv0.jpg 15,0,0,0 OK
TC-R4-5 p16_nh0_nm0_nv0.jpg 16,0,0,0 INVALID
TC-R4-6 p17_nh0_nm0_nv0.jpg 17,0,0,0 INVALID
TC-PRI-1 p16_nh1_nm0_nv0.jpg 16,1,0,0 INVALID
TC-MOCK-1 gate.jpg 3,0,0,0 OK
TC-R3-0 p4_nh0_nm0_nv0.png 4,0,0,0 OK
TC-R3-4 p5_nh0_nm0_nv2.jpg 5,0,0,2 WARN
TC-R3-5 p5_nh0_nm0_nv3.jpg 5,0,0,3 ALERT
TC-PRI-2 p5_nh0_nm1_nv3.jpg 5,0,1,3 ALERT
TC-PRI-3 p0_nh1_nm1_nv1.jpg 0,1,1,1 INVALID
TC-PRI-4 p6_nh0_nm1_nv3_a.jpg 6,0,1,3 WARN`;

for (const [id, name, counts, status] of TABLE.trim().split('\n').map(l => l.split(' '))) {
  tc(id, { input: name, expected: `${counts} → ${status}` }, async c => {
    const sent = await c.submit('staff1', [name]);
    c.check('HTTP ส่งชุด', sent.status, 201);
    const rows = await c.results('staff1', 1);
    const r = rows[0];
    c.check('ชื่อไฟล์', r.item, name);
    c.check('ไซต์', r.unit, 'U1');
    c.check('P,NH,NM,NV', r.cells.slice(4, 8).join(','), counts);
    c.check('data-status', r.status, status);
    c.check('data-original-status', r.originalStatus, status);
    c.check('data-seq', r.seq, '1');
    c.check('data-attempts', r.attempts, '1');
    c.check('data-urgent', r.urgent, 'false');
  });
}
