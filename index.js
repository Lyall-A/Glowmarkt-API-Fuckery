const config = require('./config.json');
const secrets = require('./secrets.json');

let token = null; // Replace with token to avoid re-authorizing

(async () => {
    if (!token) {
        console.log('Authorizing...');
        const auth = await getAuth();
        token = auth.token;
        console.log('Token:', token);
    }

    console.log('Getting virtual entities...');
    const virtualEntities = await getVirtualEntities();
    console.log(`Got ${virtualEntities.length} virtual entities`);

    for (const virtualEntity of virtualEntities) {
        console.log(`Getting ${virtualEntity.resources.length} resources for virtual entity ${virtualEntity.id}...`);
        const resources = await getVirtualEntityResources(virtualEntity.id);

        for (const resource of resources) {
            console.log(`Getting reading for resource ${resource.id}...`);
            const readings = await getResourceReadings(resource.id);
            
            console.log(`Daily readings over a month for ${resource.name}:`);
            console.log(readings.data.map(data => `${data.date.toLocaleString()} - ${data.value} ${readings.units}`).join('\n'));
            console.log(`Average: ${(readings.data.reduce((sum, data) => sum + data.value, 0) / readings.data.length).toFixed(2)} ${readings.units}`);
        }
    }
})();

function api(path, options = {}) {
    return fetch(`${config.baseUrl}${path}`, {
        method: options?.method || "GET",
        headers: {
            ...(options?.json ? { 'Content-Type': 'application/json' } : {}),
            token,
            applicationId: config.applicationId,
        },
        body: options?.json ? JSON.stringify(options.json) : undefined
    }).then(async res => {
        if (res.status !== 200) {
            console.log(await res.json());
            throw new Error(`Got status code ${res.status}`);
        }

        const buffer = Buffer.from(await res.arrayBuffer());
        const text = buffer.toString();
        let json;
        try { json = JSON.parse(buffer) } catch (err) { };

        return {
            status: res.status,
            statusText: res.statusText,
            buffer,
            text,
            json
        };
    });
}

async function getAuth() {
    return api('/auth', {
        method: 'POST',
        json: {
            username: secrets.username,
            password: secrets.password
        }
    }).then(res => {
        const { json } = res;

        if (!json?.valid) throw new Error(`Token not valid?`);
        if (json?.isTempAuth) throw new Error(`Got temp auth?`);

        return {
            token: json.token,
            expiry: json.exp,
            accountId: json.accountId,
            name: json.name
        };
    })
}

async function getVirtualEntities() {
    return api('/virtualentity').then(res => {
        const { json } = res;

        return json.map(virtualEntity => ({
            id: virtualEntity.veId,
            // clone: virtualEntity.clone,
            active: virtualEntity.active,
            typeId: virtualEntity.veTypeId,
            // postCode: virtualEntity.postalCode,
            applicationId: virtualEntity.applicationId,
            ownerId: virtualEntity.ownerId,
            // attributes: virtualEntity.attributes,
            resources: virtualEntity.resources.map(resource => ({
                id: resource.resourceId,
                typeId: resource.resourceTypeId,
                name: resource.name
            })),
            updatedDate: new Date(virtualEntity.updatedAt),
            createdDate: new Date(virtualEntity.createdAt),
            // children: virtualEntity.veChildren
        }));
    });
}

async function getVirtualEntityResources(id) {
    return api(`/virtualentity/${id}/resources`).then(res => {
        const { json } = res;

        return json.resources.map(resource => ({
            id: resource.resourceId,
            name: resource.name,
            typeId: resource.resourceTypeId,
            active: resource.active,
            ownerId: resource.ownerId,
            description: resource.description,
            // label: resource.label,
            units: resource.baseUnit,
            // dataSourceUnitInfo: resource.dataSourceUnitInfo,
            // dataSourceType: resource.dataSourceType,
            // dataSourceResourceTypeInfo: resource.dataSourceResourceTypeInfo,
            class: resource.classifier,
            updatedDate: new Date(resource.updatedAt),
            createdDate: new Date(resource.createdAt),
        }));
    });
}

async function getResourceTariff(id) {
    return api(`/resource/${id}/tariff`).then(res => {
        const { json } = res;

        return json.resources.map(resource => ({

        }));
    });
}

async function getResourceReadings(id, from = Date.now() - (30 * 24 * 60 * 60 * 1000), to = Date.now(), period = '1d', offset = 0) {
    return api(`/resource/${id}/readings?from=${new Date(from).toISOString().split('.')[0]}&to=${new Date(to).toISOString().split('.')[0]}&period=${period === '30m' ? 'PT30M' : period === '1h' ? 'PT1H' : period === '1d' ? 'P1D' : period === '1w' ? 'P1W' : period === '30d' ? 'P1M' : period}&offset=${offset}&function=sum`).then(res => {
        const { json } = res;

        return {
            id: json.resourceId,
            typeId: json.resourceTypeId,
            name: json.name,
            data: json.data.map(([time, value]) => ({
                date: new Date(parseInt(time, 10) * 1000),
                value
            })),
            units: json.units,
            class: json.classifier
        }
    });
}

async function getResourceFirstTime(id) {
    return api(`/resource/${id}/firsttime`).then(res => {
        const { json } = res;

        return new Date(json.data.firstTs);
    });
}

async function getResourceLastTime(id) {
    return api(`/resource/${id}/last-time`).then(res => {
        const { json } = res;

        return new Date(json.data.lastTs);
    });
}

// async function getResourceCatchup(id) {
//     return api(`/resource/${id}/catchup`).then(res => {
//         const { json } = res;

//         return null;
//     });
// }