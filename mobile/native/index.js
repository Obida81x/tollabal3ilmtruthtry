import { registerRootComponent } from "expo";
import App from "./App";
import { setup } from "./device";
setup();
registerRootComponent(App);
