// functions/index.js
"use strict";
// require the compiled output
const { api } = require("./lib/index");
const { serveMedia } = require("./lib/serveMedia")
// export the Cloud Function
exports.api = api;
exports.serveMedia = serveMedia;