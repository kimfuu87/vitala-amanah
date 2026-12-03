import { NextResponse } from "next/server";

export function GET(){
  return NextResponse.json({netWorth:505000,assets:3,policies:1,actions:2,readiness:75,mode:"public-demo"},
    {headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"public,max-age=300"}});
}
