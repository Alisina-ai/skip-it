import {endpoint,profile} from "./_lib.js";

export default endpoint("GET",async({device})=>profile(device));
