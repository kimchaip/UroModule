// repository.js — the app's access to Memento data. Only this file calls memento or holds ids.
// Written by the Memento mini app Builder (copied from the OrQueue app 2026-11-13; MyDuty uses only Holidays). The app only reads.

function repository(libraryId, fields) {
  const lib = memento.libById(libraryId);
  const ids = Object.values(fields);
  const id = (name) => (Object.prototype.hasOwnProperty.call(fields, name) ? fields[name] : name);
  // The app's names in a filter as field ids; creationTime, lastModifiedTime and operators stay as they are.
  const where = (filter) => {
    if (filter === null || typeof filter !== "object" || Array.isArray(filter)) return filter;
    const result = {};
    for (const [key, value] of Object.entries(filter)) {
      result[id(key)] = (key === "$and" || key === "$or") && Array.isArray(value) ? value.map(where) : value;
    }
    return result;
  };
  const query = (options) => {
    const result = { ...options, fields: ids };
    if ("where" in options) result.where = where(options.where);
    if (Array.isArray(options.sort)) result.sort = options.sort.map((key) => ({ ...key, field: id(key.field) }));
    return result;
  };
  const toObject = (entry) => {
    const object = { id: entry.id, title: entry.title };
    for (const [name, id] of Object.entries(fields)) object[name] = entry.field(id);
    return object;
  };
  const toValues = (object) => {
    const values = {};
    for (const [name, id] of Object.entries(fields)) if (name in object) values[id] = object[name];
    return values;
  };
  return {
    lib,
    fields,
    list: async (options) => (await lib.entries(query(options || {}))).map(toObject),
    // A filter left out takes every entry.
    count: (...filter) => lib.count(...filter.map(where)),
    sum: (name, ...filter) => lib.sum(id(name), ...filter.map(where)),
    get: async (id) => { const entry = await lib.findById(id); return entry && toObject(entry); },
    search: async (text) => (await lib.find(text)).map(toObject),
    create: async (object) => toObject(await lib.create(toValues(object))),
    update: async (id, changes) => (await lib.findById(id)).update(toValues(changes)),
    trash: async (id) => (await lib.findById(id)).trash(),
    fileUrl: (id, name, file, options) => lib.fileUrl(id, fields[name], file, options),
  };
}

const repo = {
  holidays: repository("RDk1KUBrWlUpZFdCc0dmM3ZFUkk", {  // «Holidays»
    holiday: 6,        // «Holiday», boolean
    outofduty: 10,     // «OutOfDuty», boolean
    date: 7,           // «Date», date
    title_2: 0,        // «Title», text
    calendar: 12,      // «Calendar», choice
    allday: 15,        // «AllDay», boolean
    enddate: 14,       // «EndDate», date
    starttime: 16,     // «StartTime», time
    endtime: 17,       // «EndTime», time
    location: 18,      // «Location», location
    description: 19,   // «Description», text
    remindset: 20,     // «RemindSet», boolean
    minuteset: 21,     // «MinuteSet», int
    modifiedtime: 22,  // «ModifiedTime», datetime
    createdtime: 23,   // «CreatedTime», datetime
    eid: 13,           // «eid», text
  }),
};
