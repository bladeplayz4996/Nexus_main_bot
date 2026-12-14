export const roastTriggerOptions=[
 {type:1,name:'on',description:'Enable a personal keyword or mention roast trigger.',options:[
  {type:3,name:'name',description:'Unique name for your roast rule',required:true,max_length:32},
  {type:3,name:'word',description:'Word, phrase or Discord mention',required:true,max_length:200},
  {type:3,name:'match',description:'Match a whole word, substring or complete message',required:false,choices:['word','contains','exact'].map(value=>({name:value,value}))}
 ]},
 {type:1,name:'off',description:'Remove one of your roast triggers.',options:[{type:3,name:'name',description:'Your roast rule name',required:true,max_length:32}]},
 {type:1,name:'list',description:'View your active roast triggers.',options:[{type:4,name:'page',description:'Page.',required:false,min_value:1,max_value:100000}]}
];
export const roastGroup={type:2,name:'roast',description:'Manage your personal keyword and mention roast rules.',options:roastTriggerOptions};
