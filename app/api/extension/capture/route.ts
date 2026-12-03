import { NextResponse } from "next/server";

export function POST(){
  return NextResponse.json({error:"Open your private workspace to add an asset."},
    {status:410,headers:{"Access-Control-Allow-Origin":"*"}});
}
