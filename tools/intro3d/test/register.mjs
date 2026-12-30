// node 에서 씬 모듈(assets/intro3d/scene/*.js)을 import 할 수 있게 'three' 맨 이름을 vendor 경로로 잇는다.
// usage: node --import ./tools/intro3d/test/register.mjs --test tools/intro3d/test/
import { register } from 'node:module';
register('./resolve_three.mjs', import.meta.url);
