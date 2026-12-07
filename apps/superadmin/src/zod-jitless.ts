import { z } from "zod";

// The first import of every realm that runs zod (the page, and in the app also
// the service worker and both web workers). Zod probes `new Function` to
// compile fast parsers when a schema object is built; under the
// Content-Security-Policy (nginx) that probe is reported as an `unsafe-eval`
// violation even though zod catches it. So the switch is set before any schema
// exists. Parsing without the compiled path is as correct and fast enough here.
z.config({ jitless: true });
