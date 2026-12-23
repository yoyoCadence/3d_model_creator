import { defineSheet } from '../../../kit/sheet.js';
const v=(g)=>g.rect(-60,0,60,30,{f:'#888'});
export default defineSheet({ id:'gemtest', title:'t', unit:'mm', grid:20, bounds:{x:[-60,60],y:[0,60],z:[-60,60]}, palette:[], views:{front:v,side:v,top:v} });
