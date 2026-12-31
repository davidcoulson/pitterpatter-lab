// Loaded by Home Assistant on every page: the tabs' own code waits until one is opened (lab-model.js).
import { register, tabs } from "./lab-model.js";

tabs.forEach(register);
