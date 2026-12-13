''' Verify the generated schema served to Swagger UI. '''
from django.test import TestCase


class TestOpenApi(TestCase):
    ''' Check security requirements and serializers at the HTTP contract boundary. '''

    def test_schema(self):
        response = self.client.get('/schema', HTTP_ACCEPT='application/vnd.oai.openapi+json')
        self.assertEqual(response.status_code, 200)
        schema = response.data
        paths = schema['paths']
        components = schema['components']
        self.assertEqual(components['securitySchemes']['agentBearerAuth'], {'type': 'http', 'scheme': 'bearer'})
        bearer = {'agentBearerAuth': []}
        self.assertCountEqual(paths['/api/agents/library/active']['get']['security'], [bearer, {}])
        self.assertEqual(paths['/api/agents/me']['get']['security'], [bearer])
        self.assertEqual(paths['/api/agents/receipts/{operation}']['get']['security'], [bearer])
        self.assertEqual(paths['/api/agents/oss']['post']['security'], [bearer])

        keys = paths['/api/agents/keys']['get']
        self.assertEqual(keys['security'], [{'cookieAuth': []}])
        self.assertEqual(paths['/api/agents/keys']['post']['security'], [{'cookieAuth': []}])
        listing = keys['responses']['200']['content']['application/json']['schema']
        self.assertEqual(listing['type'], 'array')
        self.assertEqual(listing['items']['$ref'], '#/components/schemas/ApiKey')
        detail = paths['/api/agents/keys/{id}']
        for method in ('patch', 'delete'):
            self.assertEqual(detail[method]['security'], [{'cookieAuth': []}])
            param = next(p for p in detail[method]['parameters'] if p['in'] == 'path' and p['name'] == 'id')
            self.assertEqual(param['schema']['type'], 'integer')
        self.assertNotIn('content', detail['delete']['responses']['204'])

        schemas = components['schemas']
        imported = schemas['RSFormCreateFromDataRequest']['properties']['item_data']['$ref']
        projected = schemas['CreateStandaloneRelativizationRequest']['properties']['item_data']['$ref']
        self.assertIn('location', schemas[imported.split('/')[-1]]['properties'])
        self.assertNotIn('location', schemas[projected.split('/')[-1]]['properties'])
