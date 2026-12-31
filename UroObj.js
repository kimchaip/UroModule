var pt = libByName("Patient") ;
var or = libByName("UroBase") ;
var cs = libByName("Consult") ;
var bu = libByName("Backup") ;
var dx = libByName("DxAutoFill") ;
var op = libByName("OperationList") ;
var rp = libByName("Report");
var hd = libByName("Holidays");

var old = {
    d : {}, 
    cur : null, 
    load : function (e) {
      //get Previous to Obj
      this.cur = null;
      let prev = e.field("Previous");
      if (!prev) {
        // no Previous yet (eg. imported entry) -> use current value as old (nothing changed)
        this.d = {};
        this.cur = e;
        return;
      }
      try {
      this.d = JSON.parse(prev, function (key, value) {
        if (value) {
          if (typeof value == "string" && value.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/)) {
            return new Date(value);
          }
          else if (typeof value == "object" && (key == "Underlying" || key == "Allergies" || key == "Photo")) {
           return Object.keys(value).map(v=>value[v]);
          }
          else {
            return value;
          }
        }
        else {
          return value;
        }
      });
      }
      catch (err) {
        log("old.load: Previous is not JSON : " + err);
        this.d = {};
        this.cur = e;
      }
    },
    save : function (e) {
      //save field value to Obj and set to Previous
      old.d = {};
      old.cur = null;
      let lb;
      if(this.lib == "Patient") lb = pt;
      else if(this.lib == "UroBase") lb = or;
      else if(this.lib == "Consult") lb = cs;
      else if(this.lib == "Backup") lb = bu;
      else if(this.lib == "DxAutoFill") lb = dx;
      else if(this.lib == "OperationList") lb = op;
      let fieldnames = lb.fields();
      for(let f of fieldnames) {
        if(f!="Previous" && f!= "OpDateCal" && f!= "Output") {
          if(old.istime(f)) {
            old.d[f] = e.field(f);
          }
          else if(my.dateIsValid(e.field(f)) || my.timeIsValid(e.field(f))) {
            old.d[f] = my.date(e.field(f));
          }
          else if(this.lib!="Patient" && (f=="Patient" || f=="DxAutoFill" || f=="OperationList")) {
            old.d[f] = e.field(f).length>0? e.field(f)[0].title: ""; 
            // keep the id too: finding the old Patient by title text is unreliable
            if (f=="Patient")
              old.d["PatientId"] = e.field(f).length>0? e.field(f)[0].id: "";
          }
          else {
            old.d[f] = e.field(f);
          }
        }
      }

      // set only when changed -> view card does not rewrite entry every time
      let str = JSON.stringify(old.d);
      if (e.field("Previous") != str)
        e.set("Previous", str);
    },
    // field ชนิด Time: Memento ให้ค่าเป็นวันที่ 2 ม.ค. 1970 (getTime เกิน 86400000)
    // my.date จะตัดเวลาเป็น 07:00 ทำให้ Previous เก็บเวลาผิด และ setx15/que เห็นว่า TimeIn ถูกแก้ทุกครั้งที่ save
    // จึงเก็บค่าเวลาตามจริงโดยไม่ผ่าน my.date
    istime : function (f) {
      return f == "TimeIn" || f == "TimeOut";
    },
    field : function (fieldname) {
      //get data by field
      if(this.cur)
        return this.value(this.cur, fieldname);
      if(fieldname in this.d)
        return this.d[fieldname];
    },
    value : function (e, f) {
      // current value in the same form as Previous
      // PatientId is not a real field (old.save keeps the Patient link id under this key)
      if (f == "PatientId") {
        let p = e.field("Patient");
        return Array.isArray(p) && p.length > 0 ? p[0].id : "";
      }
      let v = e.field(f);
      if(old.istime(f))
        return v;
      if(my.dateIsValid(v) || my.timeIsValid(v))
        return my.date(v);
      else if(f=="Patient" || f=="DxAutoFill" || f=="OperationList")
        return Array.isArray(v) && v.length>0? v[0].title: "";
      return v;
    }
};

var mer = {
  m: [],
  load: function(e) {
    let marr = JSON.parse(e.field("MergeID"));
    this.m = marr.map(o=>{
      let n = new Object();
      if(o.e == e.id) {
        n["lib"] = o.lib;
        n["e"] =  e;
      }
      else {
        n["lib"] = o.lib;
        n["e"] =  libByName(o.lib).findById(o.e);
      }
      return n;
    }).filter(n=>{
      // skip entries that no longer exist (e.g. moved from UroBase to Backup)
      if (!n.e) log("MergeID: entry not found in " + e.field("MergeID"));
      return n.e != null;
    });
  },
  save : function(e, mergeobj) {
    let m = mergeobj.map(v=>{
      let n = new Object();
      if(v) {
        n["lib"] = v.lib;
        n["e"] =  v.e.id;
      }
      return n;
    });
    
    e.set("MergeID", JSON.stringify(m));
  },
  findInx: function(e) {
    if(this.m.length>0)
      return this.m.findIndex(v=>v.e.id==e.id);
    else
      return -1;
  },
  append: function(lib, e) {
    let o = new Object();
    o["lib"] = lib;
    o["e"] = e;
    
    this.m.push(o);
  },
  newmergeid: function(e) {
    let o = [{"lib":this.lib, "e":e.id}];
    e.set("MergeID", JSON.stringify(o));
  },
  sort: function(e) {
    this.m.sort((a,b)=>{
      let q1, q2;
      if (a.lib!="Consult") 
        q1 = my.gdate(a.e.field("Date"));
      else
        q1 = my.gdate(a.e.field("ConsultDate"));
        
      if (b.lib!="Consult") 
        q2 = my.gdate(b.e.field("Date"));
      else
        q2 = my.gdate(b.e.field("ConsultDate"));
      
      if (q1==q2) {
        if (a.lib==b.lib)
          return my.gdate(a.e.creationTime)-my.gdate(b.e.creationTime);
        else if (a.lib=="Consult")
          return -1;
        else if (a.lib!="Consult")
          return 1;
      }
      else
        return q1-q2;
    });
  },
  setall: function(key, value) {
    this.m.forEach(o=>{
      o.e.set(key, value);
    });
  },
  colorall: function(e) {
    this.m.forEach(o=>{
      if(o.lib!="Consult")
        fill.color.call(uro, o.e);
      else
        fill.color.call(cso, o.e);
    });
  },
  fieldall: function(e) {
    let range = ["VisitDate","PastHx","InvResult","VisitType","Ward","DischargeDate","Track","Summary","Underlying","LOS","LOSDisp","Active"];
    for(let i = 0; i<range.length; i++) {
      let inx = this.findInx(e);
      if(range[i].indexOf("Date")>-1) {
        if(my.gdate(e.field(range[i]))!=my.gdate(old.field(range[i])))
          this.setall(range[i],  e.field(range[i]));
      }
      else if (range[i] == "VisitType") {
        if(this.m.length>1 && e.field(range[i])!="Admit")
          e.set(range[i], "Admit");
      }
      else {
        if(e.field(range[i])!=old.field(range[i]))
          this.setall(range[i],  e.field(range[i]));
      }         
    }
  },
  findLast : function(e) {
    if (e.field("Patient").length>0) {
      let ptent = pt.findById(e.field("Patient")[0].id);
      let date = e.field("VisitDate");
      return pto.findLast(false, false, ptent, date, e, this);
    }
    return [];
  },
  run : function(e) {
    let mergearr = mer.findLast.call(this, e);
    if (mergearr.length>0) {
      let mergeobj = mergearr[0];
      mer.load(mergeobj.e);
      mer.append(this.lib, e);
      mer.sort(e);
      mer.save(e, mer.m);
      mer.setall("MergeID", e.field("MergeID"));
      mer.setall("Merge", true);
      mer.setall("VisitDate", mergeobj.e.field("VisitDate"));
      mer.setall("PastHx", mergeobj.e.field("PastHx"));
      mer.setall("InvResult", mergeobj.e.field("InvResult"));
      mer.setall("VisitType", mergeobj.e.field("VisitType"))
      mer.setall("Ward", mergeobj.e.field("Ward"));
      if (mergeobj.e.field("DischargeDate"))
        mer.setall("DischargeDate", mergeobj.e.field("DischargeDate"));
      mer.setall("Track", mergeobj.e.field("Track"));
      mer.setall("Summary", mergeobj.e.field("Summary"));
      mer.setall("Underlying", mergeobj.e.field("Underlying"));
      mer.setall("LOS", mergeobj.e.field("LOS"));
      mer.setall("LOSDisp", mergeobj.e.field("LOSDisp"));
      mer.setall("Active", mergeobj.e.field("Active"));
      
      if (mer.m.length>0 && mer.m[0].lib=="Consult") {
        let mas = mer.m[0].e;
        if (!mas.field("Rx") && this.lib != "Consult" && e.field("Op")) {
          mas.set("Rx", "set " + e.field("Op"));
          mas.set("Status", "Done");
        }
        else if (mer.m.length>1 && mer.m[1].lib!="Consult" && mer.m[1].e.field("Op") && mer.m.some(m=>m.lib!="Consult" && mas.field("Rx")=="set "+m.e.field("Op"))) {
          mas.set("Rx", "set " + mer.m[1].e.field("Op"));
          mas.set("Status", "Done");
        }
      }
    }
    else {
      message("Can't find Last Admit!");
      e.set("Merge", false);
    }
  },
  cancel : function(e) {
    mer.load(e);
    mer.sort(e);
    let inx = mer.findInx(e);
    let mergeobj = null;
    if (inx>-1 && mer.m.length>0) {
      mergeobj = mer.m.splice(inx, 1);
      let o = mer.m[0].e;
      let l = mer.m[0].lib;
      if (inx==0) {  // cancel parent
        // Parent : e=normal, o=new parent
        message("This parent entry do not uncheck");
        e.set("Merge", true);
      }
      else {  // inx>0: cancel child
        if (this.lib!="Consult") {
          // Child : e=normal, o=old parent
          if (my.compDate(e.field("VisitDate"), my.dateadd(e.field("Date"), -1)) == less)
            e.set("VisitDate", my.dateadd(e.field("Date"), -1));
          // Parent+other child : e=normal, o=old parent
          if (l=="Consult" && o.field("Rx")=="set "+e.field("Op")) {
            if (mer.m.length>1 && mer.m[1].lib!="Consult" && mer.m[1].e.field("Op")) {
              o.set("Rx", "set "+mer.m[1].e.field("Op"));
              o.set("Status", "Done");
            }
            else if (mer.m.length==1) {
              o.set("Rx", "");
              o.set("Status", "Plan");
            }
          }
        }
        else {// Consult
          // Child : e=normal, o=old parent
          e.set("VisitDate", my.dateadd(e.field("ConsultDate"), -1));
        }
        if (my.compDate(e.field("VisitDate"), today) == more) {
          e.set("Ward", e.field("VisitType")=="Admit"?"Uro":"OPD");
          e.set("DischargeDate", null);
          e.set("Track", 0);
          e.set("Summary", false);
          e.set("LOS", null);
        }
        mer.save(e, mergeobj);
        mer.save(o, mer.m);
        mer.setall("MergeID", o.field("MergeID"));
        if (mer.m.length==1) o.set("Merge", false);
      }
    }
  },
  merge : function(e) {
    if (e.field("Merge")!=old.field("Merge")) {
      if (e.field("Merge")) {
        mer.run.call(this, e);
      }
      else {
        mer.cancel.call(this, e);
      }
    }
  },
  effect: function(e) {
    mer.load(e);
    if (this.m.length>1) {
      this.fieldall(e);
      this.colorall(e);
    }
  },
  // rebuild MergeID of every admission of a patient (after entries moved UroBase -> Backup get new id)
  // admission = Admit entries (not "not done") with the same VisitDate, sorted by opdate then Consult, Backup, UroBase
  // return number of admissions whose MergeID was fixed
  correct: function(ptent) {
    let libs = [{"l":ptent.linksFrom("Consult", "Patient"),"o":cso},{"l":ptent.linksFrom("Backup", "Patient"),"o":buo},{"l":ptent.linksFrom("UroBase", "Patient"),"o":uro}];
    let order = {"Consult":1, "Backup":2, "UroBase":3};
    let entries = [];
    libs.forEach(a=>{
      a.l.forEach(v=>entries.push({"lib":a.o.lib, "o":a.o, "e":v}));
    });
    let groups = {};
    let count = 0;
    entries.forEach(x=>{
      let marr;
      try { marr = JSON.parse(x.e.field("MergeID")); } catch (err) { marr = null; }
      if (!Array.isArray(marr)) return;  // never merged
      let key = my.gdate(my.date(x.e.field("VisitDate")));
      if (!groups[key]) {
        let all = entries.filter(y=>y.e.field("VisitType")=="Admit" && !(y.e.field(y.o.result)||"").match(y.o.notdonereg) && my.gdate(my.date(y.e.field("VisitDate")))==key).map(y=>({"lib":y.lib, "e":y.e, "opd":my.gdate(my.date(y.e.field(y.o.opdate)))}));
        all.sort((a,b)=>a.opd!=b.opd ? a.opd-b.opd : order[a.lib]-order[b.lib]);
        groups[key] = all;
      }
      let all = groups[key];
      if (all.length>0 && (marr.length!=all.length || all.some((a,i)=>marr[i].lib!=a.lib || marr[i].e!=a.e.id))) {
        mer.save(x.e, all);
        mer.m = all;
        mer.setall("MergeID", x.e.field("MergeID"));
        count++;
      }
    });
    return count;
  }
};
var que = {
  o: [],
  q: [],
  load: function(e) {  // load entry to q
    let lib = this.lib=="UroBase"? or: bu;
    all = lib.entries();
    que.o = all.filter(v=>my.gdate(v.field("Date"))==my.gdate(old.field("Date")) && v.field("ORType")==old.field("ORType") && v.field("Status")!="Not");
    que.q = all.filter(v=>my.gdate(v.field("Date"))==my.gdate(e.field("Date")) && v.field("ORType")==e.field("ORType") && v.field("Status")!="Not");
  },
  save : function(arr) {
    // reorder by TimeIn
    this.sorttime(arr);
    // set new que to every entry
    arr.forEach((v,i)=>{
      v.set("Que", ("0"+(i+1)).slice(-2));
    });
  },
  sortque: function(arr) {
    // order array by que asc
    arr.sort((a,b)=>a.field("Que")-b.field("Que"));
  },
  sorttime: function(arr) {
    // order arr by TimeIn asc (if any is null, TimeIn is max)
    arr.sort((a,b)=>{
      let q1 = a.field("TimeIn")? my.gdate(a.field("TimeIn")): 86400000;
      let q2 = b.field("TimeIn")? my.gdate(b.field("TimeIn")): 86400000;
      return q1-q2;
    });
  },
  findInx: function(e, arr) {
    //q.findIndex by this entry.id
    if(arr.length>0)
      return arr.findIndex(v=>v.id==e.id);
    else
      return -1;
  },
  insert: function(e, arr) {
    // get this que
    let thisq = Number(e.field("Que"));
    if (thisq>0)  // thisq > 0
      // insert this entry to position by que
      arr.splice(thisq-1, 0, e);
    else  // thisq <= 0
      // append this entry to q
      arr.push(e);
  },
  remove: function(e, arr) {
    // findInx and remove this entry from q
    let inx = this.findInx(e, arr);
    if(inx>-1)
      arr.splice(inx, 1);
  },
  run : function (e) {
    if (my.gdate(e.field("TimeIn")) != my.gdate(old.field("TimeIn")) || e.field("Que") != old.field("Que") || e.field("Status") != old.field("Status") || e.field("ORType") != old.field("ORType") || my.gdate(e.field("Date")) != my.gdate(old.field("Date"))) {
      // load old entry to o, load  new entry to q
      que.load.call(this, e);
      que.sortque(que.o);
      que.sortque(que.q);
      // remove old and save old
      if (my.gdate(e.field("Date")) != my.gdate(old.field("Date")) || e.field("ORType") != old.field("ORType")) {
        que.remove(e, que.o);
        que.save(que.o);
        e.set("Que", "00");   // for append to q
      }
      // remove new or change new 
      if (e.field("Status") == "Not") {  // change Status -> Not
        que.remove(e, que.q);
        e.set("Que", "00");
      }
      else {  
        que.remove(e, que.q);
        que.insert(e, que.q);
      }
      //reorder by TimeIn -> set new que to every entry
      que.save(que.q);
    }
  },
  oldsave : function (arr) {
    arr.forEach(v=>{
      // get que data
      let qstr = '"Que":"' + v.field("Que") + '"';
      // replace to "que":"xx" in previous
      let previous = v.field("Previous").replace(/"Que":"\d\d"/, qstr);
      // set new previous
      v.set("Previous", previous);
    });
  },
  runeffect : function(e) { // when que.save -> every entry rearrange in que -> finally save que in previous
    if(e.field("ORType")!=old.field("ORType") || my.gdate(e.field("Date"))!=my.gdate(old.field("Date"))) {
      que.oldsave(que.o);
    }
    que.oldsave(que.q);
  }
};
var emx = {
  checkduplicate : function (e) {
    let found = false;
    let libfrom = lib().title;
    let min = this.lib==libfrom? 1: 0;
    let links = e.field("Patient");
    if (links.length>0) {
      let ptent = pt.findById(links[0].id);
      let entlinks = ptent.linksFrom(this.lib, "Patient");
      if (entlinks.length > min) {
        for (let i=0; i<entlinks.length; i++) {
          if (my.gdate(entlinks[i].field(this.opdate)) == my.gdate(e.field("AppointDate")) && entlinks[i].id!=e.id){
            found = true;
            break ;
          }
        }
      } 
    }
    return found;
  },
  createnew : function (e) {
    let last = null;
    let links = e.field("Patient");
    if (links.length>0 && links[0].field("Status")!="Dead") {
      let lib = this.lib!="Consult"? or: cs;
      
      if (true) {
        let ent = new Object();
        last = lib.create(ent);
        old.save.call(this, last);
        
        last.set(this.opdate,  e.field("AppointDate"));
        last.link("Patient", links[0]);
        last.set("Dr", e.field("Dr"));
        last.set("Underlying", e.field("Underlying"));
        if (e.field("Photo").length>0)
          last.set("Photo", e.field("Photo").join());
        if(this.lib!="Consult") {
          last.set("Op", e.field("Operation"));
          last.set("Dx", e.field("Diagnosis"));
          let ortype = fill.ortypebyop(last);
          if (ortype)
            last.set("ORType", ortype);
        }
        else {
          last.set("Dx", e.field("Diagnosis"));
        }
        let vstype = fill.visittypebydx.call(this, last);
        if (vstype)
          last.set("VisitType", vstype);

        trig.BeforeEdit.call(this, last, "update");
        trig.AfterEdit.call(this, last, "create");
        //message("successfully created new Entry") ;
      }
    }
    return last;
  }, 
  run : function (e) {
    let last = null;
    let hdents = cal.getEntries(e.field("AppointDate"));
    let outofduty = false;
    let holiday = false;
    let opextra = false;
    let calname = "";
    if(hdents && hdents.length) {
      const regOH = new RegExp("or\\s*นอกเวลา", "i");
      outofduty = hdents.some(h => h.field("OutOfDuty"));
      holiday = hdents.some(h => h.field("Holiday")) || my.gday(e.field("AppointDate"))==0 || my.gday(e.field("AppointDate"))==6;
      opextra = hdents.some(h => regOH.test(h.field("Title")));
      let found = hdents.find(h => regOH.test(h.field("Title")));
      if (found) calname = found.field("Calendar");
    }
    
    let duplicate = false;
    if (e.field("EntryMx")== "F/U" &&  e.field("AppointDate")) {
      duplicate = emx.checkduplicate.call(cso, e);
      if(!duplicate) {
        last = emx.createnew.call(cso, e);
        last.show();
        cal.notify(outofduty, holiday, opextra, calname)  // warning when outofduty, holiday, opextra
      }
      else message("Check appoint date whether it is duplicated");
    }
    else if (e.field("EntryMx")== "set OR" &&  e.field("AppointDate")) {
      duplicate = emx.checkduplicate.call(uro, e);
      if(!duplicate) {
        if(outofduty) {
          if(e.field("Dr")!="ชัยพร") {
            last = emx.createnew.call(uro, e);
            last.show();
            cal.notify(outofduty, holiday, opextra, calname)  // warning when outofduty, holiday, opextra
          }
          else {
            let found = hdents.find(h=>h.field("OutOfDuty"));
            if(found) message("This 'AppointDate' overlap with '" + found.field("Title") + "' . please change Appointdate or Dr");
          }
        }
        else {
          last = emx.createnew.call(uro, e);
          last.show();
          cal.notify(outofduty, holiday, opextra, calname)  // warning when outofduty, holiday, opextra
        }
      }
      else message("check appoint date whether it is duplicated");
    }
    else if (e.field("EntryMx")=="F/U" || e.field("EntryMx")=="set OR") {
      message("Appoint date must not leave blank");
    }
    e.set("EntryMx", "<Default>");
  }
};
var dxop = {
  id : 0,
  run : function (e, create, id) {
    dxop.id = id?id:0;
    if(e.field("Status") == "Not" ) { // status not, fill Dx/Op not complete
      dxop.deletelink.call(this, e);
    }
    else { // status plan/done
      let found = dxop.findlink.call(this, e);
      if(found) {
        dxop.updatelink.call(this, e, found, create);
      }
      else {
        found = dxop.create.call(this, e);
        dxop.updatelink.call(this, e, found, create);
      }
    }
  },
  findlink : function (e) {
    let lb = this.lib=="DxAutoFill"?dx:op;
    let lbs = lb.entries();
    let found = null;
    if (lbs.length > 0) {
      found = lbs.find(d=>d.id!=dxop.id && this.title.every((v,i)=>(d.field(v)==e.field(this.link[i]))));
    }
    return found?found:null;
  },
  autofill : function (e) {
    let opLinks = e.field(opo.lib);
    if (opLinks.length == 0) return;

    let opList = opLinks[0];
    
    if (e.field("OpExtra")) {
      if(e.field("x1.5")) {
        e.set("Bonus", opList.field("PriceExtra"));
      }
      else {
        e.set("Bonus", opList.field("Price"));
      }
    }
    else if(!e.field("OpExtra")){
      e.set("Bonus", 0);
    }
    
    let oplength = fill.oplength(e);
    e.set("OpLength", oplength != null ? oplength : opList.field("Optime"));
  },
  updatelink : function (e, found, create) {
    if(e.field(this.lib).length>0) {
      let oldlink = e.field(this.lib)[0];
      if(oldlink.id!=found.id) { // change link
        e.unlink(this.lib, oldlink);
        e.link(this.lib, found);
        dxop.count.call(this, oldlink);
        dxop.count.call(this, found);
      }
    }
    else if(found) { // old link is []
      if (create)
        e.set(this.lib, found.title);
      else
        e.link(this.lib, found);
      dxop.count.call(this, found);
    }
  },
  create : function (e) {
    let o = new Object();
    let lb;
    if(this.lib=="DxAutoFill"){
      lb = dx;
      o["Dx"] = e.field("Dx");
      o["Op"] = e.field("Op");
      o["Count"] = 1;
      
      let found = lb.create(o);
    
      old.save.call(this, found);
      return found;
    }
    else {
      lb = op;
      o["OpFill"] = e.field("Op");
      o["OpList"] = "";
      o["Price"] = 0;
      o["PriceExtra"] = 0;
      o["Count"] = 1;
      o["Optime"] = fill.oplength(e);
      o["Visible"] = false; 
      
      let found = lb.create(o);
    
      old.save.call(this, found);
      return found;
    }
  },
  deletelink : function (e) {
    if(e.field(this.lib).length>0) {
      let oldlink = e.field(this.lib)[0];
      e.unlink(this.lib, oldlink);
      dxop.count.call(this, oldlink);
    
      if(this.lib == "OperationList") {
        e.set("Bonus", 0);
        e.set("OpLength", fill.oplength(e));
      }
    }
  },
  setOpType : function (e) {
    let date = e.field("Date");
    let dow = date.getDay();   // 0-6
    let op = e.field("Op").toLowerCase();
    let timein = e.field("TimeIn");
    let timeout = (timein && (timein.getHours()<8 || timein.getHours()>=16)) ? true : false;

    // link entry object
    let opLinks = e.field(opo.lib);
    if (opLinks.length == 0) return;
    
    let opList = opLinks[0];
    let hds = e.field(cal.lib);
    
    if (hds.length == 0) {
      if (!timeout && dow >= 1 && dow <= 5) {
        opList.setAttr("OpType", "ES");
        return;
      }
      else {  // OH
        opList.setAttr("OpType", "OH");
        return;
      }
    }
    
    if (hds.some(h => h.field("OutOfDuty"))) return;

    // SM (Special Medical)
    if (op.indexOf("smc") >  -1) {
      opList.setAttr("OpType", "SM");
      return;
    }

    // OH (Off-Hour)
    // เงื่อนไข: Holidays-Title = OR นอกเวลา
    const regOH = new RegExp("or\\s*นอกเวลา", "i");
    let holOH = hds.some(h => regOH.test(h.field("Title")));
    if (holOH) {
      opList.setAttr("OpType", "OH");
      return;
    }

    // ES (Elective Surgery)
    // จันทร์–ศุกร์ + ไม่ใช่วันหยุด + ไม่ใช่ OutOfDuty + เวลา 08:00–15:59
    let isholiday = hds.some(h => h.field("Holiday"));
    if (!timeout && dow >= 1 && dow <= 5 && !isholiday) {
      opList.setAttr("OpType", "ES");
      return;
    }
    else {  // EM (Emergency)
      opList.setAttr("OpType", "EM");
      return;
    }
  },
  count : function (e) {
    let linkuro = e.linksFrom("UroBase", this.lib);
    let linkbup = e.linksFrom("Backup", this.lib);
    let all = [];
    for(let i=0; i<linkuro.length; i++) {
      all.push(linkuro[i]);
    }
    for(let i=0; i<linkbup.length; i++) {
      all.push(linkbup[i]);
    }
    if(all.length>0) {
      e.set("Count", all.length);
      if (this.lib=="OperationList") {
        let total =0;
        let count =0;
        for (let i=0; i<all.length; i++) {
          let oplength = fill.oplength(all[i]);
          if(oplength) {
            total+=oplength;
            count++;
          }
        }
        if (count>0)
          e.set("Optime", Math.floor(total/count));
        else
          e.set("Optime", null);
      }
    }
    else {
      e.set("Count", 0);
      e.trash();
    }
  },
  effectother : function(e){
    let oe = this.title.map(f=>old.field(f));
    let orlinks = e.linksFrom("UroBase", this.lib);
    let bulinks = e.linksFrom("Backup", this.lib);
    if (orlinks.length+bulinks.length==0) {
      let dxops = this.lib=="DxAutoFill"?dx.entries():op.entries();
      let found = dxops.find(a=>a.id!=e.id && this.title.every((f,i)=>a.field(f) == e.field(f)) );
      if (found) {
        old.load(found);
        e = found;
        orlinks = found.linksFrom("UroBase", this.lib);
        bulinks = found.linksFrom("Backup", this.lib);
      }
    }
    
    if (orlinks.length+bulinks.length>0) {
      let all = [];
      let lib = [];
      for(let i=0; i<orlinks.length; i++) {
        all.push(orlinks[i]);
        lib.push("UroBase");
      }
      for(let i=0; i<bulinks.length; i++) {
        all.push(bulinks[i]);
        lib.push("Backup");
      }
      for(let i=0; i<all.length; i++) {
        let u = all[i];
        let l = lib[i]=="UroBase"?uro:buo;
        old.load(u);
        let ou = this.link.map(f=>old.field(f));
        if (this.title.every((f,i)=>u.field(this.link[i]) == e.field(f) && ou[i] == oe[i])) {
          rpo.updatenew(u);
          old.save.call(l, u);
        }
      }
    }
  }
};
var valid = {
  dxop : function(e){
    let dx = e.field("Dx").trim();
    if (dx) {
      if(old.field("Dx")!=dx)
        e.set("Dx", dx.replace(/-|#/g, '').replace(/\s+/g, ' '));
    }
    else {
      message("field 'Dx' must fill anything. Try again.");
      cancel();
      exit();
    }
    if (this.lib!="Consult") {
      let op = e.field("Op").trim();
      if (op) {
        if(old.field("Op")!=op)
          e.set("Op", op.replace(/-|#/g, '').replace(/\s+/g, ' '));
      }
      else {
        message("field 'Op' must fill anything. Try again.");
        cancel();
        exit();
      }
    }
  },
  //un-duplicate HN
  uniqueHN : function (e, value) {
    let unique = true;
    let HN = e.field("HN");
    if (HN != null) {
      let entries = pt.entries();
      for (let ent=0; ent<entries.length; ent++) {
        if (entries[ent].field("HN") === HN)
          if (entries[ent].id != e.id || value) 
            unique = false;
      }
      if (!unique) {
        message("field 'HN' is not unique. Try again.");
        cancel();
        exit();
      }
    }
  }, 
  //un-duplicate UroBase, Consult, Backup
  uniqueVisit : function (e, value) {
    let unique = true;
    let fieldname = [this.opdate, "Patient", "Dx", this.op];
    let lb;
    if (this.lib=="UroBase")
      lb = or;
    else if (this.lib=="Consult")
      lb = cs;
    else if (this.lib=="Backup")
      lb = bu;
    let entries = lb.entries();
    entries.forEach(v=>{
      if (fieldname.every(f=>{
        if (f.includes("Date")) 
          return my.gdate(v.field(f))==my.gdate(e.field(f));
        else if (f=="Patient") {
          if(v.field(f) && v.field(f).length>0 && e.field(f) && e.field(f).length>0){
            return v.field(f)[0].id==e.field(f)[0].id;
          }
          else {
            return false
          }
        }
        else if (f=="Rx")
          return true;
        else
          return v.field(f)==e.field(f);
      }))
        if (v.id != e.id || value) 
          unique = false;
    });
    if (!unique) {
      message("field " + fieldname.join() + " some are not unique. Try again.");
      cancel();
      exit();
    }
  },
  uniqueDxOp : function (e, create) {
    let unique = true;
    let ents = this.lib=="DxAutoFill"?dx.entries():op.entries();
    if (ents.some(v=>(create || v.id!=e.id) && this.title.every(f=>v.field(f)==e.field(f)))) {
      unique = false;
    }
    return unique;
  },
  // check opdate is not working elsewhere 
  opdateOutOfDuty : function(e) {
    let hds = e.field(cal.lib);
    if (hds.length > 0) {
      let found = hds.find(h => h.field("OutOfDuty") === true);
      if (found) {
        let title = found.field("Title");
        message("วันนี้ไม่ว่าง : " + title + ", กรุณาเปลี่ยนวันผ่าตัด");
        cancel();
      }
    }
  }
};
var fill = {
  setnewdate: function (e) {
    if (my.gdate(old.field(this.opdate)) != my.gdate(e.field(this.opdate))) {
      e.set(this.opdate, my.date(e.field(this.opdate)));
    }
    if (my.gdate(old.field("VisitDate")) != my.gdate(e.field("VisitDate"))) {
      e.set("VisitDate", my.date(e.field("VisitDate")));
    }
    if (my.gdate(old.field("DischargeDate")) != my.gdate(e.field("DischargeDate"))) {
      e.set("DischargeDate", my.date(e.field("DischargeDate")));
    }
    if (my.gdate(old.field("AppointDate")) != my.gdate(e.field("AppointDate"))) {
      e.set("AppointDate", my.date(e.field("AppointDate")));
    }
    if(this.lib!="Consult") {
      if (my.gdate(old.field("RecordDate")) != my.gdate(e.field("RecordDate"))) {
        e.set("RecordDate", my.date(e.field("RecordDate")));
      }
    }
  },
  setortype : function (e, create) {
    if(create && old.field("Op")!=e.field("Op") && e.field("Op") && old.field("ORType") == e.field("ORType")) {
      let ortype = fill.ortypebyop(e);
      if (ortype)
        e.set("ORType", ortype);
    }
  } ,
  setvisittype : function (e, create) {
    if(e.field("Merge") && e.field("VisitType") == "OPD")
      e.set("VisitType", "Admit");
    if(create && old.field("Dx")!=e.field("Dx") && e.field("Dx") && old.field("VisitType") == e.field("VisitType")) {
      let vstype = fill.visittypebydx.call(this, e);
      if (vstype)
        e.set("VisitType", vstype);
    }
  } ,
  setward : function (e) {
    if(e.field("VisitType")=="OPD" && e.field("Ward")!="OPD") {
      e.set("Ward", "OPD");
    }
    else if(e.field("VisitType")!="OPD" && e.field("Ward")=="OPD") {
      e.set("Ward", "Uro");
    }
  } ,
  setvisitdate : function (e) {
    if(this.lib!="Consult") {
      if(e.field("ORType") == "LA" && e.field("VisitType") == "OPD" && (my.compDate(e.field("VisitDate"), e.field(this.opdate)) != equal || !e.field("VisitDate"))) {
        e.set("VisitDate", e.field(this.opdate));
      }
      else if(e.field("ORType") == "LA" && e.field("VisitType") == "Admit" && (my.compDate(e.field("VisitDate"), e.field(this.opdate)) == more || !e.field("VisitDate"))) {
        e.set("VisitDate", e.field(this.opdate));
      }
      else if(e.field("ORType") == "GA" && e.field("VisitType") == "Admit" && (my.compDate(e.field("VisitDate"), e.field(this.opdate)) == more || !e.field("VisitDate"))) {
        e.set("VisitDate", my.dateadd(e.field(this.opdate), -1));
      }
    }
    else { // this.lib == "Consult"
      if(e.field("VisitType") == "OPD" && (my.compDate(e.field("VisitDate"), e.field(this.opdate)) != equal || !e.field("VisitDate"))) {
        e.set("VisitDate", e.field(this.opdate));
      }
      else if(e.field("VisitType") == "Admit" && (my.compDate(e.field("VisitDate"), e.field(this.opdate)) == more || !e.field("VisitDate"))) {
        e.set("VisitDate", e.field(this.opdate));
      }
    }
  },
  sumpasthx : function (e, date) {
    let orlinks = e.linksFrom("UroBase", "Patient");
    let bulinks = e.linksFrom("Backup", "Patient");
    let list = [] ;
    let str = "";
    if (orlinks.length>0) {
      for (let i=0; i<orlinks.length; i++) {
        if (orlinks[i].field("Status")=="Done" && my.gdate(orlinks[i].field("Date")) <= my.gdate(date)) {
          list.push(orlinks[i]);
        }
      }
    }
    if (bulinks.length>0) {
      for (let i=0; i<bulinks.length; i++) {
        if (bulinks[i].field("Status")=="Done"  && my.gdate(bulinks[i].field("Date")) <= my.gdate(date)) {
          list.push(bulinks[i]);
        }
      }
    }
    list.sort((a, b) => {
      if(a.field("Date")<b.field("Date"))
        return -1;
      else if(a.field("Date")>b.field("Date"))
        return 1;
      else
        return 0;
    });
    for(let i=0; i<list.length; i++){
      if(str) str += "\n";
      str += list[i].field("Dx") + " > " + list[i].field("Op") + " " + list[i].field("Date").toDateString().replace(/mon|tue|wed|thu|fri|sat|sun/ig,"");
    }
    return str;
  },
  pasthx : function (e) {
    let links = e.field("Patient");
    if(links.length && !e.field("PastHx")){
      let ptent = pt.findById(links[0].id) ;
      e.set("PastHx", fill.sumpasthx(ptent, my.dateadd(e.field(this.opdate), -1)));
    }
  },
  ortypebyop : function (e) {
    let libs = [or, bu];
    let matches = [];
    for (let l=0; l<libs.length; l++) {
      let ors = libs[l].find(e.field("Op"));
      if(ors.length>0) {
        for (let i=0; i<ors.length; i++) {
          if(ors[i].field("Dx")==e.field("Dx") && ors[i].field("Op")==e.field("Op") && ors[i].id!=e.id) {
            let o = new Object();
            o["dx"] = ors[i].field("Dx");
            o["op"] = ors[i].field("Op");
            o["type"] = ors[i].field("ORType");
            matches.push(o);
          }
        }
      }
    }
    
    if(matches.length>0) {
      let group = {};
      matches.forEach(v => {
        group[v.dx+">"+v.op+">"+v.type] = (group[v.dx+">"+v.op+">"+v.type] || 0) + 1;
      });
      let results = Object.keys(group).map(key => {
        let arr = key.split(">");
        let o = new Object();
        o["dx"] = arr[0];
        o["op"] = arr[1];
        o["type"] = arr[2];
        o["count"] = group[key];
        return o;
      });
      results.sort((a,b)=>{return b.count-a.count});
      return results[0].type;
    }
    else {
      return null;
    }
  },
  visittypebydx : function (e) {
    let libs = [or, bu, cs];
    let matches = [];
    for (let l=0; l<libs.length; l++) {
      let ors = libs[l].find(e.field("Dx"));
      if(ors.length>0) {
        for (let i=0; i<ors.length; i++) {
          if(ors[i].field("Dx")==e.field("Dx")  && ors[i].id!=e.id) {
            let o = new Object();
            o["dx"] = ors[i].field("Dx");
            o["type"] = ors[i].field("VisitType");
            matches.push(o);
          }
        }
      }
    }
    
    if(matches.length>0) {
      let group = {};
      matches.forEach(v => {
        group[v.dx+">"+v.type] = (group[v.dx+">"+v.type] || 0) + 1;
      });
      let results = Object.keys(group).map(key => {
        let arr = key.split(">");
        let o = new Object();
        o["dx"] = arr[0];
        o["type"] = arr[1];
        o["count"] = group[key];
        return o;
      });
      results.sort((a,b)=>{return b.count-a.count});
      return results[0].type;
    }
    else {
      if(this.lib!="Consult") {
        if(e.field("ORType")=="LA")
          return "OPD";
        else if(e.field("ORType")=="GA")
          return "Admit";
      }
      else {
        return null;
      }
    }
  },
  statusbyresult : function(e) {
    let opresult = e.field(this.result);
    let notonly = opresult.match(this.notonlyreg);
    let notdone = opresult.match(this.notdonereg);
    notonly = notonly==null?0:notonly.length;
    this.notdone = notdone==null?0:notdone.length;
    
    if(opresult) {
      if(this.notdone) {
        e.set("Status", "Not");
        e.set("DischargeDate", null);
        let links = e.field("Patient");
        if(links.length>0 && links[0].field("Status")=="Active") {
          links[0].set("Status", "Still");
        }
      }
      else if(notonly)
        e.set("Status", "Not");
      else {
        e.set("Status", "Done");
        if (e.field("VisitType") == "OPD")
          e.set("DischargeDate", e.field("VisitDate"));
      }
    }
    else {
      e.set("Status", "Plan");
      if (e.field("Merge") == false && old.field("Merge") == false)
        e.set("DischargeDate", null);
    }
  },
  djbyresult : function(e) {
    if (this.lib != "Consult" && e.field("Status") != "Not") {
        let opresult = (e.field(this.result) || "").toLowerCase();
        let optext   = (e.field("Op") || "").toLowerCase();
        
        if (!opresult) {
            e.set("DJstent", null);
            return;
        }

        // -----------------------------
        // 1) หมวด "ไม่ใส่ DJ / ทำไม่สำเร็จ"
        // -----------------------------
        const notDJregex = new RegExp(
            "(" +
            // อังกฤษ: fail … dj; ไทย: ไม่สามารถ … dj
            "((no|not|cant|can't|cannot|dont|don't|failed|fail|unable|ไม่|ไม่ได้|ไม่สามารถ)\\s*(on|retain|insert|ใส่|ถอด|off|remove|change|exchange|replace|redo|เปลี่ยน)?\\s*(rt|lt|bilat|both|right|left|bilateral)?\\s*dj)" +
            "|" +
            // ไทย: ใส่ … dj … ไม่ได้
            "((on|retain|insert|ใส่|ถอด|off|remove|change|exchange|replace|redo|เปลี่ยน)\\s*(rt|lt|bilat|both|right|left|bilateral)?\\s*dj\\s*(stent)?\\s*(ไม่ได้|ไม่สำเร็จ))" +
            ")",
            "i"
        );

        // -----------------------------
        // 2) on DJ
        // -----------------------------
        const onDJregex = new RegExp(
            "((on|retain|insert|ใส่)?\\s*(rt|lt|bilat|both|right|left|bilateral)?\\s*dj)",
            "i"
        );

        // -----------------------------
        // 3) off DJ
        // -----------------------------
        const offDJregex = new RegExp(
            "(((off|remove|ถอด)\\s*(rt|lt|bilat|both|right|left|bilateral)?\\s*dj)" +
            "|" +
            "((เอา|ถอด)\\s*(rt|lt|bilat|both|right|left|bilateral)?\\s*dj\\s*(ออก)))",
            "i"
        );
        
        // -----------------------------
        // 4) change DJ
        // -----------------------------
        const changeDJregex = new RegExp(
            "(change|exchange|replace|redo|เปลี่ยน)\\s*(rt|lt|bilat|both|right|left|bilateral)?\\s*dj",
            "i"
        );

        /// -----------------------------
        // 5) ตรวจผล
        // -----------------------------
        const isNotDJ   = notDJregex.test(opresult);
        const isOn      = onDJregex.test(opresult)     || onDJregex.test(optext);
        const isOff     = offDJregex.test(opresult)    || offDJregex.test(optext);
        const isChange  = changeDJregex.test(opresult) || changeDJregex.test(optext);
        
        e.set("DJstent", null);
        
        if (!isNotDJ) {
            if (isChange)
                e.set("DJstent", "change DJ");
            else if (isOff)
                e.set("DJstent", "off DJ");
            else if (isOn)
                e.set("DJstent", "on DJ");
        }
    }
    else if (this.lib != "Consult" && e.field("Status") == "Not") {
        e.set("DJstent", null);
    }
  },
  resultbydate : function(e) {
    let opresult = e.field(this.result);
    
    if(opresult) {
      if(this.lib!="Consult") {
        if(my.compDate(e.field("Date"), today) != more) {
          let d = my.diffDate(today, e.field("Date")).day;
          let found = opresult.match(/today\s?[+-]?[\d\s]+/ig);
          if (found) {
            let txtarr = found.map((v, i)=>{
              let num = parseInt(v.replace(/\s+/g, "").replace(/today/i, ""));
              num = isNaN(num)?0:num;
              return {"txt" : v, "inx" : i, "num" : num+d};
            });
            opresult = txtarr.reduce((t,v)=>{
              return t.replace(v.txt, "P/O day" + v.num + ": ");
            }, opresult);
          }
        }
      }
      else {
        if(my.compDate(e.field("VisitDate"), today) != more) {
          let d = my.diffDate(today, e.field("VisitDate")).day;
          let found = opresult.match(/today\s?[+-]?[\d\s]+/ig);
          if (found) {
            let txtarr = found.map((v, i)=>{
              let num = parseInt(v.replace(/\s+/g, "").replace(/today/i, ""));
              num = isNaN(num)?0:num;
              return {"txt" : v, "inx" : i, "num" : num+d};
            });
            opresult = txtarr.reduce((t,v)=>{
              return t.replace(v.txt, "P/V day" + v.num + ": ");
            }, opresult);
          }
        }
      }
      e.set(this.result, opresult);
    }
  },
  resulteffect : function(e) {
    let opresult = e.field(this.result).replace(/ +/g, ' ').trim().replace(/\n +/g, '\n');
    e.set(this.result, opresult);
    fill.statusbyresult.call(this, e);
    fill.djbyresult.call(this, e);
  },
  track : function (e) {
    if (!this.notdone && e.field("VisitType")=="Admit" && my.compDate(e.field("VisitDate"), today) != more  && e.field("DischargeDate") == null && e.field("Summary") == true && old.field("Summary") == false) {
      e.set("Track", 3);
      e.set("DischargeDate", today);
    }
    else if (!this.notdone && e.field("VisitType")=="Admit" && my.compDate(e.field("VisitDate"), today) != more && (e.field("DischargeDate") == null || my.compDate(e.field("DischargeDate"), today) == more ) ) {//Admit
      if (e.field("Track") == 0) {
        e.set("Track", 1) ;
      }
      else if (e.field("Track") == 3) {
        e.set("Track", 2) ;
      }
      e.set("DischargeDate", null);
    }
    else if (!this.notdone && e.field("VisitType")=="Admit" && my.compDate(e.field("VisitDate"), today) != more && my.compDate(e.field("DischargeDate"), today) != more ) { // D/C
      e.set("Track", 3) ;
      e.set("Summary", true);
    }
    else if (e.field("VisitType")=="Admit" && my.compDate(e.field("VisitDate"), today) == more) { // future
      e.set("Track", 0) ;
      e.set("DischargeDate", null);
    }
    else if (this.notdone) { // notdone
      e.set("Track", 0) ;
      e.set("DischargeDate", null);
    }
  },
  linkunderlying : function (e) {
    let lib = masterLib();
    let ent = masterEntry();
    if (lib.title=="UroBase"||lib.title=="Consult"||lib.title=="Backup") {
      ent.set("Underlying", e.field("Underlying").join());
    }
  },
  underlying : function (e) {
    if (this.lib == "Patient") {
      if (e.field("Underlying").join()!=old.field("Underlying").join()) {
        let urs = e.linksFrom("UroBase", "Patient");
        let bus = e.linksFrom("Backup", "Patient");
        let css = e.linksFrom("Consult", "Patient");
        for (let i=0; i<urs.length; i++) {
          urs[i].set("Underlying", e.field("Underlying").join());
        }
        for (let i=0; i<bus.length; i++) {
          bus[i].set("Underlying", e.field("Underlying").join());
        }
        for (let i=0; i<css.length; i++) {
          css[i].set("Underlying", e.field("Underlying").join());
        }
      }
    }
    else if (this.lib == "UroBase" || this.lib == "Backup" || this.lib == "Consult") {
      let p = e.field("Patient");
      if (p.length>0) {
        e.set("Underlying", p[0].field("Underlying").join());
      }
    }
  }, 
  los : function (e) {
    let diff;
    if(this.notdone) {
      diff = null;
    }
    else if (e.field("VisitDate") != null && e.field("DischargeDate") != null && my.compDate(e.field("VisitDate"), e.field("DischargeDate")) != more ) {
      diff = my.diffDate(e.field("DischargeDate"), e.field("VisitDate")).day;
    }
    else if(e.field("VisitDate") != null && e.field("DischargeDate") == null && my.compDate(e.field("VisitDate"), today) != more){
      diff = my.diffDate(today, e.field("VisitDate")).day;
    }
    else {
      diff = null;
    }
    e.set("LOS", diff);
    e.set("LOSDisp", diff);
  }, 
  dr : function (e, value) {
    let link = e.field("Patient");
    if (link.length>0 && value) {
      if (old.field("Dr")==e.field("Dr") && e.field("Dr")!=link[0].field("Dr")) {
        e.set("Dr", link[0].field("Dr"));
      }
    }
  },
  opdatecal : function (e) {
    if(e.field("Date")) {
      let time = e.field("Timein");
      let opdate = e.field("Date");
      let hs = Number(e.field("Que"))+8;
      let mm = 0;
      let ss = 0;
      if(time) {
        hs = time.getHours();
        mm = time.getMinutes();
        ss = time.getSeconds();
      }
      e.set("OpDateCal", new Date(opdate.getFullYear(), opdate.getMonth(), opdate.getDate(), hs, mm, ss));
    }
  },
  oplength : function (e) {
    if (e.field("TimeOut") > e.field("TimeIn")) {
      return e.field("TimeOut")-e.field("TimeIn");
    }
    else if (e.field("TimeIn") > e.field("TimeOut")) {
      return 86400000-(e.field("TimeIn")-e.field("TimeOut"));
    }
    else {
      return null;
    }
  },
  descripttxt : function (e) {
    let arr = [];
    if (e.field("Dx")) arr.push(e.field("Dx"));
    if (e.field(this.op)) arr.push(e.field(this.op));
    if (this.lib=="UroBase" && e.field(this.result)) arr.push(e.field(this.result));
    return arr.join("->");
  },
  ptstatus : function (e) {
    let links = e.field("Patient");
    if (links.length>0) {
      let ptent = pt.findById(links[0].id);
        
      let o = pto.findLast(true, true, ptent, today, e, this);
      let str = "" ;
      if (o.length==0) { // never Visit
        links[0].set("WardStamp",null);
        links[0].set("Ward",  e.field("VisitType")=="Admit"?e.field("Ward"):"OPD");
        links[0].set("Descript", "");
        links[0].set("Status", "Still");
        links[0].set("LastDischarge", null);
      }
      else { // ever visit
        let lib;
        if(o[0].lib=="UroBase") lib = uro;
        else if(o[0].lib=="Backup") lib = buo;
        else if(o[0].lib=="Consult") lib = cso;
          
        str = fill.descripttxt.call(lib, o[0].e);
        links[0].set("Descript", str);
        links[0].set("WardStamp", o[0].e.field("VisitDate"));
        if (o[0].e.field("VisitType")=="Admit") {
          links[0].set("Ward", o[0].e.field("Ward"));
          links[0].set("LastDischarge", o[0].e.field("DischargeDate"));
        }
        else {
          links[0].set("Ward", "OPD");
          links[0].set("LastDischarge", o[0].e.field("VisitDate"));
        }
        
        let dead = o[0].e.field(lib.result).match(/dead|death/ig);
        dead = dead?dead.length:0;
        if (o[0].e.field("Active")!=null || dead) { // last entry is active
          if (dead) { // dead
            links[0].set("Status" ,"Dead");
          }
          else  { //Admit or OPD visit today
            links[0].set("Status" ,"Active");
          }
        }
        else if (links[0].field("Status")!="Dead") { //  this entry is not active
          links[0].set("Status", "Still");
        }
      }
      return o;
    }
    return [];
  }, 
  ptnextstatus : function (e) {
    let links = e.field("Patient");
    if (links.length>0) {
      let ptent = pt.findById(links[0].id);
        
      let o = pto.findNext(true, ptent, today, e, this);
      let str = "" ;
      if (o.length==0) { // never Visit
        links[0].set("NextVisit",null);
        links[0].set("NextDescript", "");
      }
      else { // have next visit
        let lib;
        if(o[0].lib=="UroBase") lib = uro;
        else if(o[0].lib=="Backup") lib = buo;
        else if(o[0].lib=="Consult") lib = cso;
          
        str = fill.descripttxt.call(lib, o[0].e);
        links[0].set("NextDescript", str);
        links[0].set("NextVisit", o[0].e.field("VisitDate"));

        let vsdiff = my.diffDate(o[0].e.field("VisitDate"), today).day;
        if(my.compDate(o[0].e.field("VisitDate"), today) != less && vsdiff<8) {
          links[0].set("Descript", str);
        }
      }
      return o;
    }
    return [];
  },
  opdiff : function(e, o, n) {        // opdiff = opdate - today  : when future opdate and on admit, if d/c and no future opdate -> inactive (-1000)
    let links = e.field("Patient");
    if (links.length>0) {
      let ptent = links[0];
      o = o.filter(v=>v.lib!="Consult" && v.e.field("Status")!="Not");
      n = n.filter(v=>v.lib!="Consult" && v.e.field("Status")!="Not");
      if(o.length>0 && my.compDate(ptent.field("WardStamp"), today) != more && (ptent.field("LastDischarge")==null) ) { // admit or OPD OR LA
        ptent.set("OpDiff", my.diffDate(o[0].e.field("Date"), today).day * (my.compDate(o[0].e.field("Date"), today) == less ? -1 : 1));
      }
      else if(n.length>0) { // found next visit
        ptent.set("OpDiff", my.diffDate(n[0].e.field("Date"), today).day);
      }
      else { // pass last admit, or no visit
        ptent.set("OpDiff", -1000);
      }
    }
  } ,
  color : function (e) {
    if(this.lib!="Consult") {
      if(e.field("Status")=="Not") {
        if(e.field("Color")!="#5B5B5B") e.set("Color", "#5B5B5B");
      } 
      else if(e.field("Status")=="Plan") {
        if (e.field("Active")!=null){
          if (e.field("VisitType")=="OPD") {
            if(e.field("Color")!="#A7FF87") e.set("Color", "#A7FF87"); 
          } 
          else { // Admit
            if(e.field("Color")!="#5CD3FF") e.set("Color", "#5CD3FF"); 
          } 
        } 
        else { // no Active
          if (e.field("VisitType")=="OPD"){
            if(e.field("Color")!="#ABC39A") e.set("Color", "#ABC39A");
          }
          else { // Admit
            if(e.field("Color")!="#66B2FF") e.set("Color", "#66B2FF");
          } 
        } 
      }
      else if(e.field("Status")=="Done") {
        if (e.field("Active")!=null){
          if (e.field("VisitType")=="OPD") {
            if(e.field("Color")!="#6EB73D") e.set("Color", "#6EB73D"); 
          } 
          else { // Admit
            if(e.field("Color")!="#00B0F0") e.set("Color", "#00B0F0"); 
          } 
        } 
        else { // no Active
          if (e.field("VisitType")=="OPD"){
            if(e.field("Color")!="#577244") e.set("Color", "#577244");
          }
          else { // Admit
            if(e.field("Color")!="#3974AA") e.set("Color", "#3974AA");
          } 
        } 
      }
    }
    else { // lib == Consult
      if(e.field("Status")=="Not") {
        if(e.field("Color")!="#5B5B5B") e.set("Color", "#5B5B5B");
      } 
      else if (e.field("Active")!=null){
        if (e.field("VisitType")=="OPD"){
          if(e.field("Color")!="#6EB73D") e.set("Color", "#6EB73D");
        }
        else { // Admit
          if(e.field("Color")!="#00B0F0") e.set("Color", "#00B0F0");
        } 
      } 
      else { // not Active
        if (e.field("VisitType")=="OPD"){
          if(e.field("Color")!="#577244") e.set("Color", "#577244");
        }
        else { // Admit
          if(e.field("Color")!="#3974AA") e.set("Color", "#3974AA");
        } 
      }
    }
  },
  future : function(e){
    if(my.compDate(e.field(this.opdate), today) != less)
      e.set("Future", my.diffDate(e.field(this.opdate), today).day);
    else
      e.set("Future", null);
  },
  active : function(e){
    if( !this.notdone && ( (e.field("VisitType")=="Admit" && my.compDate(e.field("VisitDate"), today) != more && (e.field("DischargeDate") == null || my.compDate(e.field("DischargeDate"), today) == more)) || 
                            (e.field("VisitType")=="OPD" && my.compDate(e.field("VisitDate"), today) == equal) ) ) {//Admit or OPD visit today
      if (e.field("VisitType")=="Admit") {
        e.set("Active", my.diffDate(today, e.field("VisitDate")).day);
      }
      else if (e.field("VisitType")=="OPD") {
        e.set("Active", 0);
      }
    }
    else {
      e.set("Active", null);
    }
  },
  deletept : function (e){
    //Pt
    let ptlks = e.field("Patient");
    if (ptlks.length>0) {
      let ptent = pt.findById(ptlks[0].id) ;
      let orlinks = ptent.linksFrom("UroBase", "Patient") ;
      let bulinks = ptent.linksFrom("Backup", "Patient") ;
      let cslinks = ptent.linksFrom("Consult", "Patient") ;
      if(orlinks.length+bulinks.length+cslinks.length==0){
        ptent.trash();
      }
    }
  },
  twodigit : function(value) {
    if(value<10)
      return "0"+value.toString();
    else
      return value.toString();
  },
  ptDetail : function (e) {
    let links = e.field("Patient");
    if (links.length>0) {
      let ptent = pt.findById(links[0].id) ;
      if(ptent) {
        pto.djStamp(ptent);
        pto.reop(ptent);
      }
    }
  },
  lastOther : function (e) {
    if (e.field("Patient").length>0) {
      let ptent = pt.findById(e.field("Patient")[0].id);
      let date = e.field("VisitDate");
      return pto.findLast(true, false, ptent, date, e, this);
    }
    return [];
  },
  opDetail : function (e) {
    let links = e.field(opo.lib);
    if (links.length>0) {
      let opent = links[0] ;
      opo.fillOpList(opent);
    }
  }
};
var pto = {
  lib : "Patient",
  rearrangename : function(e) {
    let newname = e.field("PtName").replace(/\s+/g, ' ').trim();
    e.set("PtName", newname);
  }, 
  getYMD : function(birthday) {
    let ymd = []
    if(my.isDate(birthday)) {
      let ageDifMs = Date.now() - birthday.getTime();
      let ageDate = new Date(ageDifMs); // miliseconds from epoch
      ymd.push(Math.abs(ageDate.getUTCFullYear() - 1970));
      ymd.push(ageDate.getUTCMonth());
      ymd.push(ageDate.getUTCDate());
      return ymd
    }
    else if(my.isDateStr(birthday)) {
      let ageDifMs = Date.now() - new Date(birthday).getTime();
      let ageDate = new Date(ageDifMs); // miliseconds from epoch
      ymd.push(Math.abs(ageDate.getUTCFullYear() - 1970));
      ymd.push(ageDate.getUTCMonth());
      ymd.push(ageDate.getUTCDate());
      return ymd
    }
    else {
      return null
    }
  },
  getBirthday : function(ymd, ref) {
    // ref = วันที่ที่อายุ ymd นับถึง (ไม่ใส่ = วันนี้)
    let d = my.dateIsValid(ref) ? ref : today;
    if(ymd.length==3) {
      return new Date(d.getFullYear()-ymd[0], d.getMonth()-ymd[1], d.getDate()-ymd[2], 7)
    }
    else {
      return null
    }
  },
  agetext : function (e, ymd) {
    if (ymd[0]){
      e.set("Age", ymd[0] + " ปี");
    }
    else if (ymd[1]){
      e.set("Age", ymd[1] + " เดือน");
    }
    else if(ymd[2]) {
      e.set("Age" , ymd[2] + " วัน");
    }
    else {
      e.set("Age", "");
    }
  }, 
  // Birthday ว่าง แต่มี YY/MM/DD (เช่น AI ใส่อายุมา): คำนวณ Birthday ให้
  // นับอายุย้อนจากวันที่สร้าง entry (อายุที่บันทึกคืออายุ ณ วันนั้น) แล้วคิด YY/MM/DD/Age ใหม่ให้เป็นอายุวันนี้
  // คืนค่า true ถ้าได้เติม Birthday
  fillBirthday : function (e) {
    if (e.field("Birthday")) return false;
    let yy = e.field("YY"), mm = e.field("MM"), dd = e.field("DD");
    if (!yy && !mm && !dd) return false;
    let bd = this.getBirthday([yy?yy:0, mm?mm:0, dd?dd:0], e.creationTime);
    e.set("Birthday", bd);
    let ymd = this.getYMD(bd);
    e.set("YY", ymd[0]);
    e.set("MM", ymd[1]);
    e.set("DD", ymd[2]);
    this.agetext(e, ymd);
    return true;
  },
  //Age
  age : function (e) {
    let oldDOB = old.field("Birthday")?old.field("Birthday").toDateString():"";
    let eDOB = e.field("Birthday")?e.field("Birthday").toDateString():"";
    if(oldDOB != eDOB) {
      if(eDOB) {
        let ymd = this.getYMD(e.field("Birthday"));
        e.set("YY", ymd[0]);
        e.set("MM", ymd[1]);
        e.set("DD", ymd[2]);
        this.agetext(e, ymd);
      }
      else {
        e.set("YY", null)
        e.set("MM", null);
        e.set("DD", null);
        this.agetext(e, [0,0,0]);
      }
    }
    else if(old.field("YY") != e.field("YY") || old.field("MM") != e.field("MM") || old.field("DD") != e.field("DD")) {
      if(e.field("YY") || e.field("MM") || e.field("DD")) {
        let ymd = []
        ymd.push(e.field("YY")?e.field("YY"):0);
        ymd.push(e.field("MM")?e.field("MM"):0);
        ymd.push(e.field("DD")?e.field("DD"):0);
        e.set("Birthday", this.getBirthday(ymd))
        this.agetext(e, [e.field("YY"),e.field("MM"),e.field("DD")]);
      }
      else {
        e.set("Birthday", null)
      }
    }
    else {
      if(eDOB) {
        let ymd = this.getYMD(e.field("Birthday"));
        e.set("YY", ymd[0]);
        e.set("MM", ymd[1]);
        e.set("DD", ymd[2]);
        this.agetext(e, ymd);
      }
      else {
        // YY/MM/DD ไม่ได้เปลี่ยน (เช่น entry ใหม่ที่ AI สร้าง: Previous ว่าง จึงเทียบกับค่าปัจจุบัน)
        this.fillBirthday(e);
      }
    }
  }, 
  //DJ stent
  dj : function (e) {
    if (!e.field("DJstent")) {
      e.set("DJStamp", null);
    }
  }, 
  findLast : function(allvisit, withme, ptent, date, e, olib) {
    let eid ;
    let all = [];
    if (ptent) {
      let orlinks = ptent.linksFrom("UroBase", "Patient") ;
      let bulinks = ptent.linksFrom("Backup", "Patient") ;
      let cslinks = ptent.linksFrom("Consult", "Patient") ;
      // if withme==true , there is this entry and this entry is not exist, include it
      if (e) {
        eid = e.id;
        if (olib.lib == "UroBase") {
          if (withme && !orlinks.some(o=>o.id==e.id))
            orlinks.push(e);
        }
        else if (olib.lib == "Backup") {
          if (withme && !bulinks.some(o=>o.id==e.id))
            bulinks.push(e);
        }
        else if (olib.lib == "Consult") {
          if (withme && !cslinks.some(o=>o.id==e.id))
            cslinks.push(e);
        }
      }
      else {
        eid = 0;
      }
      let alllinks = [{"l":orlinks,"o":uro},{"l":bulinks,"o":buo},{"l":cslinks,"o":cso}];
      let lastvsd = 0;
      alllinks.forEach(a=>{
        if (a.l.length>0) {
          for (let i=0; i<a.l.length; i++) {
            let o = new Object();
            let notdone = a.l[i].field(a.o.result).match(a.o.notdonereg);
            o["nd"] = notdone==null?0:notdone.length;
            if ((allvisit || a.l[i].field("VisitType")=="Admit") && !o.nd && my.gdate(a.l[i].field("VisitDate")) <= my.gdate(date)) {
              if (a.l[i].id != eid) { // save to array if not this entry
                o["vsd"] = a.l[i].field("VisitDate");
                o["opd"] = a.l[i].field(a.o.opdate);
                o["lib"] = a.o.lib;
                o["e"] = a.l[i];
                all.push(o);
                // find max VisitDate
                if (lastvsd<my.gdate(a.l[i].field("VisitDate"))) {
                  lastvsd = my.gdate(a.l[i].field("VisitDate"));
                }
              }
              else if (withme && e) { // save this entry to array if withme == true
                o["vsd"] = e.field("VisitDate");
                o["opd"] = e.field(olib.opdate);
                o["lib"] = olib.lib;
                o["e"] = e;
                all.push(o);
                // find max VisitDate
                if (lastvsd<my.gdate(e.field("VisitDate"))) {
                  lastvsd = my.gdate(e.field("VisitDate"));
                }
              }
            }
          }
        }
      });
      // filter by max visitDate
      all = all.filter(o=>my.gdate(o.vsd) == lastvsd);
      // sort by opdate desc
      all.sort((a,b)=>{
        return my.gdate(b.opd)-my.gdate(a.opd);
      });
    }
    return all;
  },
  findNext : function(allvisit, ptent, date, e, olib) {
    let eid ;
    let all = [];
    if (ptent) {
      let orlinks = ptent.linksFrom("UroBase", "Patient") ;
      let bulinks = ptent.linksFrom("Backup", "Patient") ;
      let cslinks = ptent.linksFrom("Consult", "Patient") ;
      // if withme==true , there is this entry and this entry is not exist, include it
      if (e) {
        eid = e.id;
        if (olib.lib == "UroBase") {
          if (!orlinks.some(o=>o.id==e.id))
            orlinks.push(e);
        }
        else if (olib.lib == "Backup") {
          if (!bulinks.some(o=>o.id==e.id))
            bulinks.push(e);
        }
        else if (olib.lib == "Consult") {
          if (!cslinks.some(o=>o.id==e.id))
            cslinks.push(e);
        }
      }
      else {
        eid = 0;
      }
      let alllinks = [{"l":orlinks,"o":uro},{"l":bulinks,"o":buo},{"l":cslinks,"o":cso}];
      let nextvsd = Infinity;
      alllinks.forEach(a=>{
        if (a.l.length>0) {
          for (let i=0; i<a.l.length; i++) {
            let o = new Object();
            let notdone = a.l[i].field(a.o.result).match(a.o.notdonereg);
            o["nd"] = notdone==null?0:notdone.length;
            if ((allvisit || a.l[i].field("VisitType")=="Admit") && !o.nd && my.gdate(a.l[i].field("VisitDate")) > my.gdate(date)) {
              // find min VisitDate
              if (nextvsd>my.gdate(a.l[i].field("VisitDate"))) {
                nextvsd = my.gdate(a.l[i].field("VisitDate"));
              }
              o["vsd"] = a.l[i].field("VisitDate");
              o["opd"] = a.l[i].field(a.o.opdate);
              o["lib"] = a.o.lib;
              o["e"] = a.l[i];
              all.push(o);
            }
          }
        }
      });
      // filter by min visitDate
      all = all.filter(o=>my.gdate(o.vsd) == nextvsd);
      // sort by opdate desc
      all.sort((a,b)=>{
        return my.gdate(b.opd)-my.gdate(a.opd);
      });
    }
    return all;
  },
  lastDJStamp : function (ptent, date)  {
    let orlinks = ptent.linksFrom("UroBase", "Patient") ;
    let bulinks = ptent.linksFrom("Backup", "Patient") ;
    let o = null ;
    let last = null, r = null, u = null;
    if (orlinks.length>0) {
      for (let i=0; i<orlinks.length; i++) {
        if (orlinks[i].field("DJstent") && my.gdate(orlinks[i].field("Date")) > my.gdate(last) && my.gdate(orlinks[i].field("Date")) <= my.gdate(date)) {
          last = orlinks[i].field("Date");
          r=i;
        }
      }
    }
    if (bulinks.length>0) {
      for (let i=0; i<bulinks.length; i++) {
        if (bulinks[i].field("DJstent") && my.gdate(bulinks[i].field("Date")) > my.gdate(last) && my.gdate(bulinks[i].field("Date")) <= my.gdate(date)) {
          last = bulinks[i].field("Date");
          u=i;
        }
      }
    }
    if (last != null){
      if (u==null)
        o = orlinks[r] ;
      else if (u!=null)
        o = bulinks[u] ;
    }
    return o ;
  },
  djStamp : function (ptent) {
    let d = this.lastDJStamp(ptent, today) ;
    if (!d) { // not found
      ptent.set("DJstent", null);
      ptent.set("DJStamp", null);
    } 
    else if (d){ // found off, on, change DJ before
      if (d.field("DJstent") == "off DJ") {
        ptent.set("DJstent", null);
        ptent.set("DJStamp", d.field("Date"));
      }
      else {
        ptent.set("DJstent", "on DJ");
        ptent.set("DJStamp", d.field("Date"));
      }
    }
  },
  reop : function(ptent) {
    let orlinks = ptent.linksFrom("UroBase", "Patient") ;
    let bulinks = ptent.linksFrom("Backup", "Patient") ;
    let alllinks = [];
    orlinks.forEach(v=>{
      alllinks.push(v);
    });
    bulinks.forEach(v=>{
      alllinks.push(v);
    });
    alllinks = alllinks.filter(v=>v.field("Status")!="Not");
    let result = [];
    if(alllinks.length>0){
      result = alllinks.filter((v,i,a)=>a.some(u=>u.id != v.id && my.gdate(u.field("Date"))>=my.gdate(v.field("Date")) && Math.floor((my.gdate(u.field("Date"))-my.gdate(v.field("Date")))/86400000)<=14 && u.field("Status")=="Done"));
    }
    ptent.set("ReOpValue", result.length);
  }
};
var uro = {
  lib : "UroBase",
  opdate : "Date",
  op : "Op",
  result : "OpResult",
  notonlyreg : /งด[^\u0E30-\u0E39]/,
  notdonereg : /ไม่ทำ/,
  notdone : null,
  setopextra : function (e) {
    let opLinks = e.field(opo.lib);
    if (opLinks.length == 0) {
      e.set("OpExtra", false);
      return;
    }

    let opList = opLinks[0];
    
    if(e.field("AutoOpExtra")){
      if (opList.attr("OpType") == "OH") {
        e.set("OpExtra", true);
      }
      else {
        e.set("OpExtra", false);
      }
    }
  },
  setDJstent : function (e) {
    let links = e.field("Patient");
    if (links.length>0) {
      if (links[0].field("DJStamp") == null) { // never ever DJStamp
        if(e.field("DJstent") == "change DJ" || e.field("DJstent") == "off DJ")
          e.set("DJstent", null);
      }
      else if (my.compDate(e.field("Date"), links[0].field("DJStamp")) == more && my.compDate(e.field("Date"), today) == more) { // ever DJStamp, future entry
        if (e.field("DJstent"))
          e.set("DJstent", null) ;
      }
      else if (my.compDate(e.field("Date"), links[0].field("DJStamp")) == more && my.compDate(e.field("Date"), today) != more) { // ever DJStamp, after Stamp but not future entry
        if (!links[0].field("DJstent")) {// ever off DJ, get only on DJ
          if (e.field("DJstent") == "change DJ" || e.field("DJstent") == "off DJ")
            e.set("DJstent", null) ;
        }
        else { // ever on DJ or change DJ, get off or change DJ, if on -> change DJ
          if (e.field("DJstent") == "on DJ")
            e.set("DJstent", "change DJ") ;
        }
      }
      else if (e.field("Date") < links[0].field("DJStamp")){// edit entry before last DJStamp, can't edit
        e.set("DJstent", old.field("DJstent"));
      }
      else if (my.compDate(e.field("Date"), links[0].field("DJStamp")) == equal) {// this entry is last DJStamp
        if (!links[0].field("DJstent")) {// this entry is off DJ, get only off or changeDJ
          if (e.field("DJstent") == "on DJ") 
              e.set("DJstent", null) ;
        }
        else { // this entry is on DJ, must check last DJStamp before
          let ptent = pt.findById(links[0].id) ;
          let d = pto.lastDJStamp(ptent, my.dateadd(e.field("Date"), -1)) ;
          if (d != null && d.field("DJstent") != "off DJ") { // ever on or change DJ before -> get only off or change DJ
            if (e.field("DJstent") == "on DJ") 
              e.set("DJstent", "change DJ") ;
          } 
          else { // never on DJ or ever off DJ before -> get only on DJ
            if (e.field("DJstent") == "change DJ" || e.field("DJstent") == "off DJ") 
              e.set("DJstent" , null) ;
          }
        } 
      }
    }
  },
  setx15 : function (e) {
    if((e.field("Dx") && old.field("Dx")!=e.field("Dx") || e.field("Date")!=null && my.gday(old.field("Date"))!=my.gday(e.field("Date")) || e.field("TimeIn")!=null && my.gdate(old.field("TimeIn"))!=my.gdate(e.field("TimeIn"))) ) {
      let str = e.field("Dx").toLowerCase();
      let isstone = false;
      let isorextra = false;
      
      if ((str.indexOf("stone")!=-1 || str.indexOf("uc")!=-1 || str.indexOf("rc")!=-1 || str.indexOf("vc")!=-1 || str.indexOf("calculi")!=-1) && str.indexOf("orchi")==-1)  // match stone, not orchi
        isstone = true;
        
      if ((my.gday(e.field("Date"))==6 || my.gday(e.field("Date"))==0) )
        isorextra = true;
      if (e.field("TimeIn") != null)
        if (e.field("TimeIn").getHours() < 8 || e.field("TimeIn").getHours() >= 16)
          isorextra = true;
     
      if(isstone && isorextra) {
        e.set("x1.5", true) ;
      }
      else {
        e.set("x1.5", false) ;
      }
    }
  },
  setoptype : function (e) {
    let opLinks = e.field(opo.lib);
    if (opLinks.length == 0) {
      e.set("OpType", "");
    }
    else {
      e.set("OpType", opLinks[0].attr("OpType"));
    }
  }
};
var buo = {
  lib : "Backup",
  opdate : "Date",
  op : "Op",
  result : "OpResult",
  notonlyreg : /งด[^\u0E30-\u0E39]/,
  notdonereg : /ไม่ทำ/,
  notdone : null
}
var cso = {
  lib : "Consult",
  opdate : "ConsultDate",
  op : "Rx",
  result : "Rx",
  notonlyreg : /ไม่ดู/,
  notdonereg : /ไม่มา/,
  notdone : null
};
var dxo = {
  lib : "DxAutoFill",
  link : ["Dx","Op"],
  title : ["Dx","Op"],
  validate : function(e){
    let dx = e.field("Dx").trim();
    let op = e.field("Op").trim();
    if (dx && op) {
      if(old.field("Dx")!=dx)
        e.set("Dx", dx.replace(/-|#/g, '').replace(/\s+/g, ' '));
      if(old.field("Op")!=op)
        e.set("Op", op.replace(/-|#/g, '').replace(/\s+/g, ' '));
    }
    else {
      message("field 'Dx' and 'Op' must fill anything. Try again.");
      cancel();
      exit();
    }
  },
  effect : function(e, create, unique){
    let orlinks = e.linksFrom("UroBase", this.lib);
    let bulinks = e.linksFrom("Backup", this.lib);
    let all = [];
    for(let i=0; i<orlinks.length; i++) {
      all.push(orlinks[i]);
    }
    for(let i=0; i<bulinks.length; i++) {
      all.push(bulinks[i]);
    }
    if (all.length>0) {
      for(let i=0; i<all.length; i++) {
        let u = all[i];
        if (this.title.some((f,i)=>u.field(this.link[i]) != e.field(f))) { // update related child.dxop
          this.title.forEach((f,i)=>u.set(this.link[i], e.field(f)));
          // if non unique, move dx link to other entry
          let pid = unique?0:e.id;
          dxop.run.call(this, u, create, pid);
          // op link is update
          dxop.run.call(opo, u, create);
          dxop.setOpType(u);
          uro.setopextra(u);
          dxop.autofill(u);
          uro.setoptype(u);
        }
      }
    }
    
    if (!unique) { // if non unique, re count this link after move link to other
      orlinks = e.linksFrom("UroBase", this.lib);
      bulinks = e.linksFrom("Backup", this.lib);
    }
    
    if (orlinks.length+bulinks.length>0) {
      e.set("Count", orlinks.length+bulinks.length);
    }
    else {
      e.set("Count", 0);
      e.trash();
    }
  }
};
var opo = {
  lib : "OperationList",
  link : ["Op"],
  title : ["OpFill"],
  validate : function(e){
    let op = e.field("OpFill").trim();
    if (op) {
      if(old.field("Op")!=op)
        e.set("OpFill", op.replace(/-|#/g, '').replace(/\s+/g, ' '));
    }
    else {
      message("field 'OpFill' must fill somebuthing. Try again.");
      cancel();
      exit();
    }
    e.set("OpList", e.field("OpList").trim());

    if(e.field("Price") > 0 && e.field("PriceExtra") == 0) {
      e.set("PriceExtra", e.field("Price")*1.5);
    }
    else if(e.field("Price") == 0 && e.field("PriceExtra") > 0) {
      e.set("Price", e.field("PriceExtra")*2/3);
    }
    else if(e.field("Price") > 0 && e.field("PriceExtra") > 0 && e.field("Price")*1.5 != e.field("PriceExtra")) {
      e.set("PriceExtra", e.field("Price")*1.5);
    }
  },
  fillOpList : function(e) {

    // ใช้ AI เฉพาะเมื่อ Visible ยังไม่ถูกตั้งค่า
    if (e.field("Visible") === true) return;

    var opText = e.field("OpFill");
    var currentOpList = e.field("OpList");

    // ใช้ AI เฉพาะเมื่อ OpList ยังว่าง
    if (currentOpList.trim() !== "") return;

    // โหลดรายการ OperationList ทั้งหมด
    var entries = op.entries().filter(o => o.field("OpList"));
    var ops = entries.map(o => o.field("OpFill"));
    // -----------------------------
    // STEP 1: ให้ AI เลือก OpList ที่ใกล้เคียงที่สุด
    // -----------------------------
    var response = ai()
      .model("gpt-4o-mini")
      .system(
        "You are a medical operation classifier. " +
        "Match new surgical terms to the closest known OpFill. " +
        "If similarity is low, return UNKNOWN."
      )
      .ask(
        "Given this operation text: \"" + opText + "\"\n" +
        "Choose the closest OpFill from this list:\n" +
        JSON.stringify(ops, null, 2) +
        "\nReturn plain text"
      );

    // ถ้าไม่พบ → ไม่ต้องทำอะไร
    if (!response || response === "UNKNOWN") {
      return;
    }
    
    // -----------------------------
    // STEP 2: หา entry ที่ match OpList
    // -----------------------------
    var matched = entries.find(o => o.field("OpFill") == response);
    if (!matched) return; // ถ้าไม่เจอจริง ๆ → ปล่อย default

    // -----------------------------
    // STEP 3: Autofill ค่าอื่น ๆ จากรายการที่ match
    // -----------------------------
    e.set("OpList", matched.field("OpList"));
    e.set("OpGroup", matched.field("OpGroup").join(","));
    e.set("Price", matched.field("Price"));
    e.set("PriceExtra", matched.field("PriceExtra"));
    e.set("Visible", true);  // Visible = true = ผ่าน AI แล้ว 
  },
  fillVisible : function(e) {
    log(old.field("OpList") + " : " + e.field("OpList"));
    if (old.field("OpList").trim() != e.field("OpList")) {
        e.set("Visible", false);
    }
  },
  effect : function(e, create, unique){
    let orlinks = e.linksFrom("UroBase", this.lib);
    let bulinks = e.linksFrom("Backup", this.lib);
    let all = [];
    for(let i=0; i<orlinks.length; i++) {
      all.push(orlinks[i]);
    }
    for(let i=0; i<bulinks.length; i++) {
      all.push(bulinks[i]);
    }
    if (all.length>0) {
      for(let i=0; i<all.length; i++) {
        let u = all[i];
        if (this.title.some((f,i)=>u.field(this.link[i]) != e.field(f))) { // update related child.dxop
          this.title.forEach((f,i)=>u.set(this.link[i], e.field(f)));
          // if non unique, move op link to other entry
          let pid = unique?0:e.id;
          dxop.run.call(this, u, create, pid);
          dxop.setOpType(u);
          uro.setopextra(u);
          dxop.autofill(u);
          uro.setoptype(u);
          // dx link is update
          dxop.run.call(dxo, u, create);
        }
      }
    }
    
    if (!unique) { // if non unique, re count this link after move link to other
      orlinks = e.linksFrom("UroBase", this.lib);
      bulinks = e.linksFrom("Backup", this.lib);
    }
    
    if (orlinks.length+bulinks.length>0) {
      e.set("Count", orlinks.length+bulinks.length);
    }
    else if (!create) {
      e.set("Count", 0);
      e.set("Optime", null);
      e.trash();
    }
  }
};
var rpo = {
  lib : "Report",
  setAll : function (r, e) {
    //---Date, Patient, Dx, Op, ORType, Extra, LOS
    r.set("OpDate", e.field("Date"));
    r.set("Dx", e.field("Dx"));
    r.set("Op", e.field("Op"));
    r.set("ORType", e.field("ORType"));
    r.set("Extra", e.field("OpExtra"));
    r.set("Dr", e.field("Dr"));
    r.set("LOS", e.field("LOS"));
    r.set("OpDateCal", e.field("OpDateCal"));
    r.set("OpLength", e.field("OpLength"));

    //---OpGroup, Organ
    if (e.field("OperationList").length>0){
      r.set("OpGroup", e.field("OperationList")[0].field("OpList"));
      r.set("Organ", e.field("OperationList")[0].field("OpGroup").join(" "));
    }
      
    //---WeekDay
    r.set("WeekDay", my.wkname(my.gday(e.field("Date")) ));
    //---Dead
    if(e.field("Patient").length>0 && e.field("Patient")[0].field("Status")=="Dead")
      r.set("Dead","Dead");
    else
      r.set("Dead","Alive");
    //---Clavien + ผลตรวจจาก FollowUp
    rpo.setResults(r, e);
  },
  // set ทีละ field ถ้า Report ยังไม่ได้สร้าง field นั้น จะไม่ทำให้ trigger ทั้งหมดล้ม
  // ค่าว่างจะล้าง field (กรณีลบผลใน FollowUp ทีหลัง)
  put : function (r, name, value) {
    try {
      r.set(name, (value === undefined || value === "") ? null : value);
    }
    catch (err) {
      log("Report " + name + ": " + err);
    }
  },
  // จับคู่ผลใน FollowUp กับการผ่าตัดนี้จากวันที่
  //   ก่อนผ่าตัด: imaging / PSA ล่าสุดภายใน 180 วัน, biopsy (Patho) ล่าสุดภายใน 365 วันก่อนวันผ่าตัด
  //   patho ของการผ่าตัดนี้: Patho ตั้งแต่วันผ่าตัดถึง 120 วัน ที่การผ่าตัดนี้เป็นครั้งล่าสุดก่อนวันที่ของผล
  setResults : function (r, e) {
    let cl = null;
    try {
      cl = e.field("Clavien");
    }
    catch (err) {}
    rpo.put(r, "Clavien", cl);
    let opdate = my.date(e.field("Date"));
    if (!opdate || e.field("Patient").length == 0) return;
    let ptent = e.field("Patient")[0];
    let fus = [];
    try {
      fus = ptent.linksFrom("FollowUp", "Patient");
    }
    catch (err) {
      return;
    }
    let dayms = 86400000;
    let d0 = my.gdate(my.date(opdate));
    let dayOf = function (f) {
      return f.field("Date") ? my.gdate(my.date(f.field("Date"))) : null;
    };
    let has = function (v) {
      return v !== undefined && v !== null && v !== "";
    };
    // ผลล่าสุดก่อนวันผ่าตัดที่มีค่าใน field นี้
    let before = function (types, field, days, strict) {
      let best = null, bd = -1;
      fus.forEach(f => {
        let fd = dayOf(f);
        if (fd === null || types.indexOf(f.field("Type")) < 0 || !has(f.field(field))) return;
        if ((strict ? fd < d0 : fd <= d0) && fd >= d0 - days * dayms && fd > bd) {
          best = f;
          bd = fd;
        }
      });
      return best;
    };
    let val = function (f, field) {
      return f ? f.field(field) : null;
    };
    let img = ["CT", "KUB", "US", "IVP", "MRI"];

    //---ก่อนผ่าตัด: นิ่วข้างที่ผ่าตัด (ทุกค่าจากผลเดียวกัน), ต่อมลูกหมาก, PSA
    let side = rpo.opside(e);
    let st = null, sv = null, sd = -1;
    fus.forEach(f => {
      let fd = dayOf(f);
      if (fd === null || img.indexOf(f.field("Type")) < 0 || fd > d0 || fd < d0 - 180 * dayms || fd <= sd) return;
      let v = rpo.stonesFor(f, side);
      if (v) {
        st = f;
        sv = v;
        sd = fd;
      }
    });
    rpo.put(r, "StoneSide", sv ? sv.side : null);
    rpo.put(r, "StoneSite", sv ? sv.site : null);
    rpo.put(r, "StoneSize", sv ? sv.size : null);
    rpo.put(r, "StoneN", sv ? sv.n : null);
    rpo.put(r, "StoneHU", sv ? sv.hu : null);
    rpo.put(r, "Hydro", rpo.hydroFor(st, side));
    let vol = val(before(img, "ProstateVol", 180, false), "ProstateVol");
    rpo.put(r, "ProstateVol", vol);
    rpo.put(r, "PIRADS", val(before(img, "PIRADS", 180, false), "PIRADS"));
    let psa = val(before(["PSA"], "PSA", 180, false), "PSA");
    rpo.put(r, "PSAPre", psa);
    rpo.put(r, "PSAD", (psa && vol) ? Math.round(psa / vol * 100) / 100 : null);

    //---biopsy ก่อนผ่าตัด
    let bx = before(["Patho"], "Cell", 365, true);
    rpo.put(r, "BxCell", val(bx, "Cell"));
    rpo.put(r, "BxGleason", val(bx, "Gleason"));
    rpo.put(r, "BxGG", val(bx, "GradeGroup"));
    rpo.put(r, "BxCores", val(bx, "Cores"));

    //---patho ของการผ่าตัดนี้
    let opdays = [];
    rpo.allops(ptent).forEach(v => {
      if (v.field("Status") == "Done" && v.field("Date"))
        opdays.push(my.gdate(my.date(v.field("Date"))));
    });
    let pa = null, pd = -1;
    fus.forEach(f => {
      let fd = dayOf(f);
      if (fd === null || f.field("Type") != "Patho" || fd < d0 || fd > d0 + 120 * dayms) return;
      // มีการผ่าตัดอื่นหลังการผ่าตัดนี้แต่ก่อนผล -> ผลนี้เป็นของการผ่าตัดนั้น
      if (opdays.some(od => od > d0 && od <= fd)) return;
      if (!pa || fd < pd) {
        pa = f;
        pd = fd;
      }
    });
    rpo.put(r, "PathoCell", val(pa, "Cell"));
    rpo.put(r, "PathoGrade", val(pa, "Grade"));
    rpo.put(r, "Gleason", val(pa, "Gleason"));
    rpo.put(r, "GradeGroup", val(pa, "GradeGroup"));
    rpo.put(r, "pT", val(pa, "pT"));
    rpo.put(r, "pN", val(pa, "pN"));
    rpo.put(r, "Margin", val(pa, "Margin"));
    rpo.put(r, "LVI", val(pa, "LVI"));
    rpo.put(r, "Muscle", val(pa, "Muscle"));
    rpo.put(r, "NodesPos", val(pa, "NodesPos"));
    rpo.put(r, "NodesTotal", val(pa, "NodesTotal"));
    rpo.put(r, "TumorSize", val(pa, "TumorSize"));
    rpo.put(r, "PathoNo", val(pa, "PathoNo"));
  },
  // ข้างของการผ่าตัดจาก Op (ถ้าไม่ระบุ ดู Dx): "Rt", "Lt", "Bilat" หรือ null
  opside : function (e) {
    let one = function (t) {
      t = String(t || "");
      let rt = /\b(rt|right)\b|ขวา/i.test(t), lt = /\b(lt|left)\b|ซ้าย/i.test(t);
      if (/bilat|both|ทั้งสองข้าง|2\s*ข้าง/i.test(t) || (rt && lt)) return "Bilat";
      return rt ? "Rt" : lt ? "Lt" : null;
    };
    return one(e.field("Op")) || one(e.field("Dx"));
  },
  // ค่าในผล imaging ของ FollowUp
  data : function (f) {
    try {
      return JSON.parse(f.field("Data") || "{}") || {};
    }
    catch (err) {
      return {};
    }
  },
  // นิ่วในผล imaging เฉพาะข้างที่ผ่าตัด (นิ่วที่ไม่มีข้าง เช่น bladder นับด้วย); ไม่มีนิ่วข้างนั้น -> null
  stonesFor : function (f, side) {
    let all = rpo.data(f).stones;
    if (!Array.isArray(all) || all.length == 0) {
      // ผลที่พิมพ์เอง (ไม่มี Data): ใช้ field ตรงๆ ถ้าข้างไม่ขัดกับการผ่าตัด
      let fs = f.field("StoneSide");
      if (!f.field("StoneSize") || (side && side != "Bilat" && fs && fs != side && fs != "Bilat")) return null;
      return { side : fs, site : f.field("StoneSite"), size : f.field("StoneSize"), n : f.field("StoneN"), hu : f.field("StoneHU") };
    }
    let ss = all.filter(x => !side || side == "Bilat" || !x.side || x.side == side || x.side == "Bilat");
    if (ss.length == 0) return null;
    let big = ss[0];
    ss.forEach(x => {
      if ((x.mm || 0) > (big.mm || 0)) big = x;
    });
    if (!big.mm) return null;
    let sides = [];
    ss.forEach(x => {
      if (x.side && sides.indexOf(x.side) < 0) sides.push(x.side);
    });
    return {
      side : sides.length > 1 || sides.indexOf("Bilat") >= 0 ? "Bilat" : sides[0] || null,
      site : big.site || null,
      size : big.mm || null,
      n : ss.reduce((a, x) => a + (typeof x.n == "number" ? x.n : 2), 0),
      hu : big.hu || null
    };
  },
  // Hydro ข้างที่ผ่าตัด; ผลที่ไม่ได้แยกข้าง (ผลเก่า หรือใบรายงานไม่ระบุข้าง) ใช้ค่ารวม
  hydroFor : function (f, side) {
    if (!f) return null;
    let hs = rpo.data(f).hydroSide;
    if (!hs) return f.field("Hydro");
    if (side == "Rt" || side == "Lt") return hs[side] || null;
    // ผ่าตัดสองข้างหรือไม่ระบุข้าง: เอาข้างที่หนักกว่า
    let g = ["none", "mild", "moderate", "severe"];
    return g.indexOf(hs.Rt) >= g.indexOf(hs.Lt) ? hs.Rt : hs.Lt;
  },
  // หา Report ของ entry นี้จากค่าปัจจุบัน (ใช้กับปุ่ม action และ trigger ของ FollowUp)
  find : function (e) {
    if (e.field("Patient").length == 0) return null;
    let rps = e.field("Patient")[0].linksFrom("Report", "Patient");
    for (let i = 0; i < rps.length; i++) {
      if (my.gdate(my.date(rps[i].field("OpDate"))) == my.gdate(my.date(e.field("Date"))) && rps[i].field("Dx") == e.field("Dx") && rps[i].field("Op") == e.field("Op"))
        return rps[i];
    }
    return null;
  },
  // อัปเดตผลตรวจใน Report ทุกการผ่าตัดของคนไข้คนนี้ (เรียกเมื่อ FollowUp เปลี่ยน)
  allops : function (ptent) {
    let all = [];
    ptent.linksFrom("UroBase", "Patient").forEach(v => all.push(v));
    ptent.linksFrom("Backup", "Patient").forEach(v => all.push(v));
    return all;
  },
  // จับคู่การผ่าตัด (UroBase + Backup ที่ Status ไม่ใช่ Not) กับ Report ของคนไข้คนนี้ แล้วแก้ให้ตรงกัน
  //   1. คู่ที่ตรงกัน (วันที่ + ORType + Dx + Op): อัปเดต Report ด้วย setAll
  //   2. การผ่าตัดที่ไม่มีคู่ แต่มี Report ที่ไม่มีคู่วันเดียวกัน: ใช้ Report นั้น อัปเดตด้วย setAll
  //   3. การผ่าตัดที่ยังไม่มีคู่: สร้าง Report ใหม่
  //   4. Report ที่เหลือ (ไม่มีการผ่าตัดคู่ หรือซ้ำ): ใส่ "1" ใน field Output ไม่ลบ
  // Report ที่จับคู่ได้จะล้าง Output
  // drop = true: trash unmatched Reports instead of marking Output = 1 (used for the old Patient)
  // skip: entry id to leave out (the entry just moved to another Patient may still be listed here)
  reconcile : function (ptent, drop, skip) {
    let res = {"refreshed":0, "updated":0, "created":0, "unmatch":0};
    let day = function (v) { return my.gdate(my.date(v)); };
    let ops = rpo.allops(ptent).filter(e => e.field("Status") != "Not" && (!skip || e.id != skip));
    // linksFrom returns a Java List: its forEach gives no index, so copy to a JS array and use index loops
    let rpl = ptent.linksFrom("Report", "Patient");
    let rps = [];
    for (let k = 0; k < rpl.length; k++) rps.push(rpl[k]);
    let used = [];
    for (let k = 0; k < rps.length; k++) used.push(false);
    let mark = function (r, v) {
      try { r.set("Output", v); } catch (err) { log("Report Output: " + err); }
    };
    let take = function (i, e) {
      used[i] = true;
      rpo.setAll(rps[i], e);
      mark(rps[i], "");
    };
    let left = [];
    // 1. exact match
    for (let j = 0; j < ops.length; j++) {
      let e = ops[j];
      let i = -1;
      for (let k = 0; k < rps.length && i < 0; k++) {
        let r = rps[k];
        if (!used[k] && day(r.field("OpDate")) == day(e.field("Date")) && r.field("ORType") == e.field("ORType") && r.field("Dx") == e.field("Dx") && r.field("Op") == e.field("Op"))
          i = k;
      }
      if (i > -1) {
        take(i, e);
        res.refreshed++;
      }
      else
        left.push(e);
    }
    // 2. same date, 3. create
    for (let j = 0; j < left.length; j++) {
      let e = left[j];
      let i = -1;
      for (let k = 0; k < rps.length && i < 0; k++) {
        if (!used[k] && day(rps[k].field("OpDate")) == day(e.field("Date")))
          i = k;
      }
      if (i > -1) {
        take(i, e);
        res.updated++;
      }
      else {
        rpo.createnew(e);
        res.created++;
      }
    }
    // 4. mark the rest
    for (let k = 0; k < rps.length; k++) {
      if (!used[k]) {
        if (drop)
          rps[k].trash();
        else
          mark(rps[k], "1");
        res.unmatch++;
      }
    }
    return res;
  },
  // หลังบันทึก entry ใน UroBase / Backup: ให้ Report ของคนไข้ตรงกับการผ่าตัดปัจจุบัน
  // เปลี่ยน Status เป็น Not หรือเปลี่ยน Patient -> ลบ Report ของค่าเดิมก่อน
  // แล้ว reconcile คนไข้คนนี้ และคนไข้เดิมถ้าเปลี่ยน Patient
  sync : function (e) {
    let pts = [];
    if (e.field("Patient").length > 0)
      pts.push(e.field("Patient")[0]);
    let name = old.field("Patient");
    let oldid = old.field("PatientId");
    let ptchanged = oldid ? !pts.some(p => p.id == oldid) : (name && !pts.some(p => p.title == name));
    if ((old.field("Status") != "Not" && e.field("Status") == "Not") || ptchanged)
      rpo.deleteold(e);
    let o = ptchanged ? rpo.oldpt(e) : null;
    if (o && pts.some(p => p.id == o.id)) o = null;
    if (o) pts.push(o);
    pts.forEach(p => {
      try {
        let isold = o != null && p.id == o.id;
        rpo.reconcile(p, isold, isold ? e.id : null);
      }
      catch (err) {
        log("Report sync " + p.title + ": " + err);
      }
    });
  },
  syncPatient : function (ptent) {
    rpo.allops(ptent).forEach(e => {
      if (e.field("Status") == "Not") return;
      let r = rpo.find(e);
      if (r)
        rpo.setResults(r, e);
    });
  },
  createnew : function (e) {
    if(e.field("Status") != "Not"){
      let ent = new Object();
      let r = rp.create(ent);
      
      if(e.field("Patient").length>0){
        r.link("Patient", e.field("Patient")[0]);
      }
      rpo.setAll(r, e);
    }
  },
  updatenew : function (e) {
    if(old.field("Status") != "Not" && e.field("Status") != "Not"){
      //update
      let ptent = rpo.oldpt(e);
      if (ptent) {
        let rps = ptent.linksFrom("Report", "Patient");
        if (rps.length>0) {
          for (let r=0; r<rps.length; r++) {
            if (my.gdate(my.date(rps[r].field("OpDate"))) == my.gdate(my.date(old.field("Date"))) && rps[r].field("ORType") == old.field("ORType") && rps[r].field("Dx") == old.field("Dx") && rps[r].field("Op") == old.field("Op")) {
              rpo.setAll(rps[r], e);
              break;
            }
          }
        }
      }
    }
    else if(old.field("Status") == "Not" && e.field("Status") != "Not" ){
      //create
      this.createnew(e);
    }
    else if(old.field("Status") != "Not" && e.field("Status") == "Not" ){
      //delete
      this.deleteold(e);
    }
  }, 
  // Patient ของค่าเดิม (old): ใช้ link ใน entry ตรงๆ ถ้ายังเป็นคนเดิม
  // ไม่ใช้ pt.find() เป็นหลัก เพราะค้นจากข้อความ อาจหาไม่เจอหรือได้คนอื่น
  oldpt : function (e) {
    let id = old.field("PatientId");
    if (id) {
      let byid = pt.findById(id);
      if (byid) return byid;
    }
    let name = old.field("Patient");
    let cur = e.field("Patient");
    if (cur.length > 0 && (!name || cur[0].title == name))
      return cur[0];
    if (!name) return null;
    let ptlks = pt.find(name);
    return ptlks.length > 0 ? pt.findById(ptlks[0].id) : null;
  },
  deleteold : function (e) {
    if(old.field("Status") != "Not"){
      let ptent = rpo.oldpt(e);
      if (ptent) {
        let rps = ptent.linksFrom("Report", "Patient");
        if (rps.length>0) {
          for (let r=0;  r<rps.length; r++){
            if (my.gdate(my.date(rps[r].field("OpDate"))) == my.gdate(my.date(old.field("Date"))) && rps[r].field("Dx") == old.field("Dx") && rps[r].field("Op") == old.field("Op")){
              rps[r].trash();
              break;
            }
          }
        }
      }
    }
  }
};

var cal = {
  lib : "Holidays",

  run : function(e, isCreate) {
    let opdate = e.field(this.opdate);   // field opdate ใน UroBase

    if (!opdate) {
      cal.deletelink(e);
      return;
    }

    let founds = cal.findlink(e, opdate);

    if (founds.length > 0) {
      cal.updatelink(e, founds, isCreate);
    }
    else {
      cal.deletelink(e);
    }
  },
  findlink : function(e, opdate) {
    let lbs = hd.entries();   // library Holidays
    if (lbs.length == 0) return [];

    // ค้นหา วันตรงกับ opdate + วันหยุดนักขัตร + วันที่ไม่อยู่ รพ.
    let strdate = opdate.toDateString();
    return lbs.filter(h => h.field("Date").toDateString() == strdate);
  },
  updatelink : function(e, founds, isCreate) {
    let old = e.field(cal.lib);

    if (old.length > 0) {
      let mapId = {};
      old.forEach(o => mapId[o.id] = o);
      founds.forEach(f => {
        if (!mapId[f.id]) {
          e.link(cal.lib, f);
        }
        delete mapId[f.id];
      });
      Object.values(mapId).forEach(o => e.unlink(cal.lib, o));
    }
    else {
      founds.forEach(f => {
        if (isCreate) e.set(cal.lib, f.title);
        else e.link(cal.lib, f);
      });
    }
  },
  deletelink : function(e) {
    let old = e.field(cal.lib);
    if (old.length > 0) {
      old.forEach(o => e.unlink(cal.lib, o));
    }
  },
  getEntries : function(date) {
    let hds = hd.entries();
    if (!my.dateIsValid(date) || hds.length == 0) return [];
    
    let strdate = date.toDateString();
    return hds.filter(h => h.field("Date").toDateString()==strdate);
  },
  notify : function (outofduty, holiday, opextra, own) {
    if(outofduty || holiday || opextra) {  // warning when outofduty, holiday, opextra
      let textarr = [];
      const calName = ["Calendar","Sak","Krissana","Suthee"];
      const translate = ["ชัยพร", "เอกณัฏฐ์","กฤษณะ","สุธี"];
      if(outofduty) textarr.push("out of office");
      if(holiday) textarr.push("holiday");
      if(opextra) textarr.push("ORนอกเวลา " + translate[calName.indexOf(own)]);
      message("Warning : Date is overlap with " + textarr.join());
    }
  }
};

var sync = {
  // sync Google Sheet not more than once per HOURS for whole library (per phone)
  HOURS : 1,
  path : function (fieldname) {
    return "lastsync_" + fieldname + ".txt";   // default folder (/Workload)
  },
  // last sync time (ms) : use last non-empty line, in case write appends to file
  last : function (fieldname) {
    try {
      let f = file(this.path(fieldname));
      let text = String(f.readAll() || "");
      f.close();
      let lines = text.split(/\r?\n/).filter(l=>l.trim());
      return lines.length? Number(lines[lines.length-1]) || 0: 0;
    }
    catch (err) {
      return 0;
    }
  },
  savetime : function (fieldname, ms) {
    try {
      let f = file(this.path(fieldname));
      f.writeLine(String(ms));
      f.close();
    }
    catch (err) {
      log("save sync time: " + err);
    }
  },
  run : function(e, fieldname) {
    let now = Date.now();
    if(now - this.last(fieldname) < this.HOURS*3600000)
      return;
    try {
      if(fieldname=="orsync") {
        or.syncGoogleSheet();
      }
      this.savetime(fieldname, now);   // sync fail -> not save time, try again next time
    }
    catch (err) {
      log("syncGoogleSheet " + fieldname + ": " + err);
    }
  }
};

// ===== aic : ทำ trigger ที่ขาดไปของ entry ที่ AI ใน Memento สร้างหรือแก้ =====
// การเขียนโดย AI ไม่ทำให้ trigger ทำงาน AI จึงใส่ "_mcp": "create" | "update" ลงใน Previous
// (ชื่อ "_mcp" เป็นชื่อเดิมตั้งแต่สมัย uro-mcp คงไว้เพราะคำสั่งของ AI ใช้ชื่อนี้)
// - เปิดการ์ด entry: BeforeViewCard / PatientBeforeViewCard / DxBeforeViewCard / OpListBeforeViewCard
//   เรียก aic.catchUp ก่อน old.save (ซึ่งจะลบเครื่องหมายทิ้ง)
// - เปิด library: trigger "Opening a library" เรียก aic.catchUpLibrary(lib()) (ดู AiCatchUp/README.md)
// ส่ง "update" ให้ BeforeEdit เสมอ เพราะ entry ถูกบันทึกแล้ว ถ้าส่ง "create"
// valid.uniqueHN / uniqueVisit / uniqueDxOp จะนับ entry ตัวเองเป็นข้อมูลซ้ำ
var aic = {
  DAYS : 30,          // เปิด library: ดูเฉพาะ entry ที่ถูกแก้ภายในกี่วัน
  MAX_PER_RUN : 30,
  FOLLOWUP_DAYS : 3,  // FollowUp ไม่มี Previous: sync Report ของคนไข้ที่มี FollowUp แก้ภายในกี่วัน
  map : function (libname) {
    let m = {
      "UroBase":       { obj: uro, before: "BeforeEdit",        after: "AfterEdit" },
      "Backup":        { obj: buo, before: "BeforeEdit",        after: "AfterEdit" },
      "Consult":       { obj: cso, before: "BeforeEdit",        after: "AfterEdit" },
      "Patient":       { obj: pto, before: "PatientBeforeEdit", after: "PatientAfterEdit" },
      "DxAutoFill":    { obj: dxo, before: "DxBeforeEdit",      after: "DxAfterEdit" },
      "OperationList": { obj: opo, before: "OpListBeforeEdit",  after: "OpListAfterEdit" }
    };
    return m[libname] || null;
  },
  marked : function (e) {
    let p = e.field("Previous");
    return !!p && String(p).indexOf('"_mcp"') >= 0;
  },
  // ทำ trigger ของ entry ที่มีเครื่องหมาย 1 ตัว คืนค่า null ถ้าผ่าน หรือข้อความถ้าไม่ผ่าน
  // เอาเครื่องหมายออกก่อน: ถ้า trigger ไม่ผ่าน จะไม่ถูกทำซ้ำทุกครั้งที่เปิด ให้แก้เองในแอป
  // entry ที่สร้างใหม่ Previous จะว่างเหมือน entry ใหม่ในแอป entry ที่แก้ยังมีค่าเดิมให้เทียบ
  run : function (e, m, libname) {
    let action = "update";
    try {
      let d = JSON.parse(e.field("Previous"));
      if (d._mcp == "create") action = "create";
      delete d._mcp;
      e.set("Previous", Object.keys(d).length > 0 ? JSON.stringify(d) : "");
    }
    catch (err) {
      e.set("Previous", "");
    }
    // validator เรียก message() + cancel() + exit() ซึ่งจะหยุด script ทั้งตัว (และอาจยกเลิกการเปิดการ์ด)
    // ระหว่างทำจึงเก็บข้อความไว้แล้ว throw แทน
    let realMessage = message, realCancel = cancel, realExit = exit;
    let lastMsg = "";
    let stop = {};
    message = function (t) { lastMsg = String(t); };
    cancel = function () {};
    exit = function () { throw stop; };
    let why = null;
    try {
      trig[m.before].call(m.obj, e, "update");
      trig[m.after].call(m.obj, e, action);
    }
    catch (err) {
      why = err === stop ? lastMsg : String(err);
      log("aic " + libname + " " + e.id + ": " + why);
    }
    finally {
      message = realMessage;
      cancel = realCancel;
      exit = realExit;
    }
    return why;
  },
  // เปิดการ์ด: คืนค่า true ถ้า entry มีเครื่องหมายและได้ทำ trigger แล้ว (สำเร็จหรือไม่ก็ตาม)
  catchUp : function (e, libname) {
    if (!aic.marked(e)) return false;
    let m = aic.map(libname);
    if (!m) return false;
    let why = aic.run(e, m, libname);
    if (why == null)
      message("AI: ทำ trigger ที่ค้างของ entry นี้แล้ว");
    else
      message("AI: ทำ trigger ไม่ผ่าน ต้องเปิดแก้แล้วบันทึกเอง: " + why);
    return true;
  },
  // เปิด library: ทำทุก entry ที่มีเครื่องหมาย (ครั้งละไม่เกิน MAX_PER_RUN) ตามลำดับที่ AI เขียน
  catchUpLibrary : function (lb) {
    let name = lb.title;
    let now = new Date().getTime();
    if (name == "FollowUp") {
      let since = now - aic.FOLLOWUP_DAYS * 86400000;
      let seen = {};
      lb.entries().forEach(function (f) {
        if (f.lastModifiedTime.getTime() < since) return;
        let p = f.field("Patient");
        if (p.length == 0 || seen[p[0].id]) return;
        seen[p[0].id] = true;
        try { rpo.syncPatient(p[0]); }
        catch (err) { log("aic FollowUp " + p[0].title + ": " + err); }
      });
      return;
    }
    let m = aic.map(name);
    if (!m) return;
    let since = now - aic.DAYS * 86400000;
    let marked = lb.entries().filter(function (e) {
      return e.lastModifiedTime.getTime() >= since && aic.marked(e);
    });
    if (marked.length == 0) return;
    marked.sort(function (a, b) { return a.lastModifiedTime - b.lastModifiedTime; });
    let ok = 0, failed = [];
    for (let i = 0; i < marked.length && i < aic.MAX_PER_RUN; i++) {
      let why = aic.run(marked[i], m, name);
      if (why == null) ok++;
      else failed.push(marked[i].title + ": " + why);
    }
    let left = marked.length - Math.min(marked.length, aic.MAX_PER_RUN);
    let text = "AI: ทำ trigger ที่ค้างใน " + name + " " + ok + " รายการ";
    if (left) text += ", เหลือ " + left + " (เปิดใหม่เพื่อทำต่อ)";
    if (failed.length) text += "\nต้องเปิดแก้เอง: " + failed.join("; ");
    message(text);
  }
};

var trig = {
  DailyPtUpdate : function (all) {
    for (let i=0; i<all.length; i++) {
      let p = all[i]
      if (p.field("Done")==true) {
        p.set("Done", false) ;
      }
      if(p.field("Birthday")) {
        let ymd = pto.getYMD(p.field("Birthday"));
        p.set("YY", ymd[0]);
        p.set("MM", ymd[1]);
        p.set("DD", ymd[2]);
        pto.agetext(p, ymd);
      }
    }
  },
  DailyChildUpdate : function (all) {
    let change = false;
    for (let i=0; i<all.length; i++) {
      let e = all[i];
      if (e.field("Future") != null || e.field("Active") != null) { 
        fill.future.call(this, e);
        fill.track.call(this, e);
        fill.los.call(this, e);
        fill.active.call(this, e);
        fill.opdiff.call(this, e, fill.ptstatus.call(this, e), fill.ptnextstatus.call(this, e));
        fill.color.call(this, e);
        e.set("Done", true);
        change = true;
      }
      else {
        e.set("Done", false);
      }
    }
  }, 
  DailyUpdateAll : function () {
    let pta = pt.entries();
    trig.DailyPtUpdate(pta);
    //log("patient update done!");
      
    let ura = or.entries();
    trig.DailyChildUpdate.call(uro, ura);
    //log("urobase update done!");
      
    let csa = cs.entries();
    trig.DailyChildUpdate.call(cso, csa);
    //log("cosult update done!");
  }, 
  PatientBeforeViewCard : function (e) {
    aic.catchUp(e, "Patient");
    pto.fillBirthday(e);
    pto.djStamp(e);
    pto.reop(e);
    old.save.call(pto, e);
  }, 
  PatientOpenEdit : function(e, value) {
    old.save.call(pto, e);
  }, 
  PatientBeforeEdit : function (e, value) {
    pto.rearrangename(e);
    old.load(e);
    valid.uniqueHN(e, value=="create");
    fill.underlying.call(pto, e);
    pto.age(e);
    pto.dj(e);

    let contact = e.field("Contact")
    if(e.field("Phone") && old.field("Phone") != e.field("Phone")) {
      AndroidContacts.create(e.field("PtName"), 
        {phone:e.field("Phone")});
    }
    else if(contact && contact.phone && old.field("Phone") != contact.phone) {
      e.set("Phone", contact.phone);
    }
  }, 
  PatientAfterEdit : function (e, value) {
    old.load(e);

    old.save.call(pto, e);
  }, 
  PatientUpdatingField : function (e) {
    // update track
    if(e.field("Done")==true) {
      let o = pto.findLast(false, true, e, today);
      if (o.length>0) {
        if (e.field("Done") && o.some(l=>l.e.field("Track") == 1)) {
          if (o.some(l=>l.e.field("Active") != null)) { // Admit
            for (let i=0; i<o.length; i++) {
              o[i].e.set("Track", 2);
            }
          }
        }
      }
    }
  }, 
  PatientBeforeLink : function (e) {
    fill.linkunderlying(e);
  }, 
  PatientAfterLink : function (e) {
    
  }, 
  PatientBeforeUnlink : function (e) {
    
  }, 
  PatientAfterUnlink : function (e) {
    
  }, 
  OpenEdit : function(e, value) {
    old.save.call(this, e);
  }, 
  BeforeEdit : function (e, value) {
    old.load(e);
    valid.dxop.call(this, e); //fill dx,op complete 
    fill.setnewdate.call(this, e);
    cal.run.call(this, e, value=="create");
    valid.opdateOutOfDuty.call(this, e);
    valid.uniqueVisit.call(this, e, value=="create");
    fill.underlying.call(this, e);
    fill.resulteffect.call(this, e);
    fill.future.call(this, e);
    if (this.lib!="Consult") {
      fill.setortype(e, value=="create");
    }
    fill.setvisittype.call(this, e, value=="create");
    fill.setward.call(this, e);
    fill.setvisitdate.call(this, e);
    fill.resultbydate.call(this, e);
    fill.pasthx.call(this, e);
    fill.track.call(this, e);
    if (value=="create" || !e.field("MergeID"))
      mer.newmergeid.call(this, e);
    mer.merge.call(this, e);
    if (this.lib!="Consult") {
      uro.setDJstent(e);
      uro.setx15(e);
      dxop.run.call(opo, e, value=="create");
      dxop.setOpType(e);
      uro.setopextra(e);
      dxop.autofill(e);
      uro.setoptype(e);
      dxop.run.call(dxo, e, value=="create");
      que.run.call(this, e);
      fill.opdatecal(e);
    }
    fill.los.call(this, e);
    fill.dr(e, value=="create");
    fill.active.call(this, e);
    fill.opdiff.call(this, e, fill.ptstatus.call(this, e), fill.ptnextstatus.call(this, e));
    fill.color.call(this, e);
    mer.effect(e);
  }, 
  AfterEdit : function (e, value) {
    emx.run.call(this, e);
    old.load(e);
    if (this.lib!="Consult") {
      let change = false;
      fill.ptDetail(e);
      // try fill OpList by AI
      fill.opDetail(e);
      // manipulate que in urobase and save que to previous
      que.load.call(this, e);
      que.sortque(que.o);
      que.sortque(que.q);
      rpo.sync(e);
      que.runeffect(e);
      
      if (this.lib=="UroBase") {
        sync.run(e, "orsync");
      }
    }
    old.save.call(this, e);
  }, 
  BeforeViewCard : function (e) {
    // entry ที่ AI สร้าง/แก้: ทำ trigger ที่ค้างก่อน (AfterEdit เรียก old.save ให้แล้ว)
    if (aic.catchUp(e, this.lib)) return;
    old.save.call(this, e);
  },
  BeforeUpdatingField : function (e) {
    old.load(e);
    fill.setnewdate.call(this, e);
    if (this.lib!="Consult") {
      fill.setortype(e, false);
    }
    fill.setvisittype.call(this, e, false);
    fill.setward.call(this, e);
    fill.setvisitdate.call(this, e);
    fill.track.call(this, e);
    if (!e.field("MergeID"))
      mer.newmergeid.call(this, e);
    mer.merge.call(this, e);
    if (this.lib!="Consult") {
      que.run.call(this, e);
    }
    fill.los.call(this, e);
    fill.active.call(this, e);
    fill.opdiff.call(this, e, fill.ptstatus.call(this, e), fill.ptnextstatus.call(this, e));
    fill.color.call(this, e);
    mer.effect(e);
  }, 
  AfterUpdatingField : function (e) {
    old.load(e);
    if (this.lib!="Consult") {
      let change = false;
      // manipulate que in urobase and save que to previous
      que.load.call(this, e);
      que.sortque(que.o);
      que.sortque(que.q);
      que.runeffect(e);
      rpo.sync(e);
      
      sync.run(e, "orsync");
    }
    old.save.call(this, e);
  }, 
  BeforeDelete : function (e) {
    old.load(e);
    if (this.lib!="Consult") {
      que.load.call(this, e);
      que.sortque(que.q);
      que.remove(e, que.q);
      que.save(que.q);
    }
    if (e.field("Merge")==true) {
      e.set("Merge", false);
      mer.cancel.call(this, e);
    }
  }, 
  AfterDelete : function (e) {
    old.load(e);
    let o = fill.lastOther.call(this, e);
    if(o.length>0) {
      let lib ;
      if(o[0].lib=="UroBase") lib = uro;
      else if(o[0].lib=="Backup") lib = buo;
      else if(o[0].lib=="Consult") lib = cso;
      fill.opdiff.call(lib, o[0].e, fill.ptstatus.call(lib, o[0].e), fill.ptnextstatus.call(lib, o[0].e));
    }
    if (this.lib!="Consult") {
      let change = false;
      dxop.deletelink.call(dxo, e);
      dxop.deletelink.call(opo, e);
      rpo.deleteold(e);
      // manipulate que in urobase and save que to previous
      que.load.call(this, e);
      que.sortque(que.o);
      que.sortque(que.q);
      que.runeffect(e);
      
      sync.run(e, "orsync");
    }
    cal.deletelink(e);
    fill.deletept(e);
  }, 
  FollowUpAfterEdit : function (e, value) {
    if (e.field("Patient").length > 0)
      rpo.syncPatient(e.field("Patient")[0]);
  },
  FollowUpAfterDelete : function (e) {
    if (e.field("Patient").length > 0)
      rpo.syncPatient(e.field("Patient")[0]);
  },
  // ไม่มี view card trigger มาก่อน: เพิ่มไว้สำหรับ entry ที่ AI สร้าง/แก้ (ตั้งใน Opening an Entry View card)
  DxBeforeViewCard : function (e) {
    if (aic.catchUp(e, "DxAutoFill")) return;
    old.save.call(dxo, e);
  },
  DxOpenEdit : function(e, value) {
    old.save.call(dxo, e);
  },
  DxBeforeEdit : function (e, value) {
    old.load(e);
    dxo.validate(e);
    dxo.effect(e, value=="create", valid.uniqueDxOp.call(dxo, e, value=="create"));
  },
  DxAfterEdit : function (e, value) {
    old.load(e);
    dxop.effectother.call(dxo, e);
    old.save.call(dxo, e);
  },
  OpListBeforeViewCard : function (e) {
    if (aic.catchUp(e, "OperationList")) return;
    old.save.call(opo, e);
  },
  OpListOpenEdit : function(e, value) {
    old.save.call(opo, e);
  },
  OpListBeforeEdit : function (e, value) {
    old.load(e);
    opo.validate(e);
    opo.fillVisible(e);
    opo.effect(e, value=="create", valid.uniqueDxOp.call(opo, e, value=="create"));
  }, 
  OpListAfterEdit : function (e, value) {
    old.load(e);
    dxop.effectother.call(opo, e);
    old.save.call(opo, e);
  }, 
  HDBeforeEdit : function (e, value) {
    if(e.field("AllDay")) {
        if (e.field("Date")) {
            let sd = new Date(e.field("Date"));
            let start = new Date(sd.getFullYear(), sd.getMonth(), sd.getDate());
            let ed = e.field("EndDate") ? new Date(e.field("EndDate")) : my.dateadd(sd, 1);
            let end = new Date(ed.getFullYear(), ed.getMonth(), ed.getDate());
            if (start.getTime() >= end.getTime()) {
                end = my.dateadd(start, 1);
            }
        
            e.set("Date", start);
            e.set("EndTime", end);
            e.set("StartTime", start);
            e.set("EndTime", end);
        }
    }
    else {
        if (e.field("Date") && e.field("StartTime")) {
            let sd = new Date(e.field("Date"));
            let st = new Date(e.field("StartTime"));
            let start = new Date(sd.getFullYear(), sd.getMonth(), sd.getDate(), st.getHours(), st.getMinutes(), st.getSeconds());
            let ed = e.field("EndDate") ? new Date(e.field("EndDate")) : sd;
            let et = e.field("EndTime") ? new Date(e.field("EndTime")) : new Date(st.getTime() + 60 * 60 * 1000);
            let end = new Date(ed.getFullYear(), ed.getMonth(), ed.getDate(), et.getHours(), et.getMinutes(), et.getSeconds());
            if (start.getTime() > end.getTime()) {
                end = my.dateadd(end, 1);
            }

            e.set("Date", start);
            e.set("EndDate", end);
            e.set("StartTime", start);
            e.set("EndTime", end);
        }
        else {
            message("require StartTime");
            cancel();
        }
    }
  }, 
  HDAfterEdit : function (e, value) {
    if(value == "create") {
      e.set("CreatedTime",e.creationTime);
      e.set("ModifiedTime",e.lastModifiedTime);
    }
    else {
      e.set("ModifiedTime",e.lastModifiedTime);
    }
    hd.syncGoogleSheet();
  }
};
